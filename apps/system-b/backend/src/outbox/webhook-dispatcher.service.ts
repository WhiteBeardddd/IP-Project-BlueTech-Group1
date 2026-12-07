import {
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import {
  INTEGRATION_REQUEST_ID_HEADER,
  INTEGRATION_SIGNATURE_HEADER,
  JOB_BOARD_WEBHOOK_PATH,
  PORTS,
  WEBHOOK_RETRY,
  type ApplicationStatus,
  type HrmsWebhookEvent,
  type OutboxEntry,
} from '@bluetech/shared';
import { SupabaseService } from '../supabase/supabase.service.js';
import { ApplicantViewService } from './applicant-view.js';
import { WebhookQueueService } from './webhook-queue.service.js';

const CLAIM_LEASE_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
const SWEEP_BATCH = 25;
const DEFAULT_SWEEP_INTERVAL_MS = 5_000;

class DeliveryError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/**
 * Delivers HRMS -> Job Board webhooks from the `outbox` table.
 *
 * transition_application() inserts an outbox row in the same transaction as the
 * stage change, so no update is lost even if this process or the Job Board is
 * down. Sweeps publish due IDs to RabbitMQ; its consumer delivers them in the
 * background. The outbox retains exponential retry timing. Each request is HMAC-signed with the shared
 * integration key and carries the outbox id, so the Job Board applies it once.
 */
@Injectable()
export class WebhookDispatcherService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WebhookDispatcherService.name);
  private timer?: NodeJS.Timeout;
  private sweeping = false;
  private rerun = false;
  /** Last sweep failure, so an outage is logged once rather than every few seconds. */
  private lastSweepError: string | null = null;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly views: ApplicantViewService,
    private readonly config: ConfigService,
    private readonly queue: WebhookQueueService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  onApplicationBootstrap() {
    this.queue.start(id => this.deliver(id));
    const interval = Number(this.config.get('WEBHOOK_SWEEP_INTERVAL_MS') ?? DEFAULT_SWEEP_INTERVAL_MS);
    if (interval > 0) {
      this.timer = setInterval(() => void this.sweep(), interval);
      this.timer.unref();
    }
    this.kick();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Fire-and-forget: deliver whatever is due now. */
  kick(): void {
    void this.sweep();
  }

  /** Publishes due IDs to RabbitMQ. Returns how many the broker confirmed. */
  async sweep(): Promise<number> {
    if (this.sweeping) {
      this.rerun = true;
      return 0;
    }
    this.sweeping = true;
    let attempted = 0;
    try {
      do {
        this.rerun = false;
        const { data, error } = await this.db
          .from('outbox')
          .select('id')
          .neq('status', 'SENT')
          .not('next_attempt_at', 'is', null)
          .lte('next_attempt_at', new Date().toISOString())
          .order('created_at', { ascending: true })
          .limit(SWEEP_BATCH);
        if (error) {
          if (error.message !== this.lastSweepError) {
            this.logger.error(`Outbox sweep query failed: ${error.message} (logged once until it changes)`);
            this.lastSweepError = error.message;
          }
          return attempted;
        }
        if (this.lastSweepError) {
          this.logger.log('Outbox sweep recovered');
          this.lastSweepError = null;
        }
        // The queue's single active consumer processes one task at a time.
        for (const { id } of data) {
          try { await this.queue.publish(id); }
          catch {
            // Leave the row due; a later sweep retries after the broker reconnects.
            return attempted;
          }
          attempted++;
        }
      } while (this.rerun);
      return attempted;
    } finally {
      this.sweeping = false;
    }
  }

  /** Admin "retry now" for a failed delivery. */
  async retry(id: string): Promise<OutboxEntry> {
    const { data, error } = await this.db
      .from('outbox')
      .update({ status: 'PENDING', attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null })
      .eq('id', id)
      .neq('status', 'SENT')
      .select('id')
      .maybeSingle();
    if (error || !data) throw new NotFoundException('No undelivered outbox entry with that id');
    this.kick();
    const row = await this.db.from('outbox').select('*').eq('id', id).single();
    if (row.error) throw new NotFoundException('Outbox entry not found');
    return row.data;
  }

  /** One worker attempt. HTTP failures are recorded; database failures reject the task. */
  private async deliver(id: string): Promise<void> {
    const entry = await this.claim(id);
    if (!entry) return;

    const attempts = entry.attempts + 1;
    try {
      await this.post(await this.buildEvent(entry, attempts));
      const saved = await this.db
        .from('outbox')
        .update({
          status: 'SENT',
          attempts,
          sent_at: new Date().toISOString(),
          next_attempt_at: null,
          last_error: null,
        })
        .eq('id', id);
      if (saved.error) throw saved.error;
      this.logger.log(`Webhook ${entry.event_type} ${id} delivered (attempt ${attempts})`);
    } catch (err) {
      const error = err instanceof DeliveryError ? err : new DeliveryError(String(err), true);
      const retry = error.retryable && attempts < WEBHOOK_RETRY.maxAttempts;
      const next = retry ? new Date(Date.now() + backoffMs(attempts)).toISOString() : null;
      const saved = await this.db
        .from('outbox')
        .update({
          status: retry ? 'PENDING' : 'FAILED',
          attempts,
          next_attempt_at: next,
          last_error: error.message.slice(0, 1000),
        })
        .eq('id', id);
      if (saved.error) throw saved.error;
      this.logger.warn(
        `Webhook ${id} failed (attempt ${attempts}): ${error.message}` +
          (retry ? `; retrying at ${next}` : '; giving up until retried from Settings'),
      );
    }
  }

  /** Reserves a due row so two sweeps (or two instances) don't double-send. */
  private async claim(id: string): Promise<OutboxEntry | null> {
    const now = Date.now();
    const { data, error } = await this.db
      .from('outbox')
      .update({ next_attempt_at: new Date(now + CLAIM_LEASE_MS).toISOString() })
      .eq('id', id)
      .neq('status', 'SENT')
      .lte('next_attempt_at', new Date(now).toISOString())
      .select('*')
      .maybeSingle();
    if (error) {
      throw new Error(`Could not claim outbox ${id}: ${error.message}`);
    }
    return data;
  }

  private async buildEvent(entry: OutboxEntry, attempt: number): Promise<HrmsWebhookEvent> {
    if (!entry.application_id) throw new DeliveryError('Outbox entry has no application', false);
    let application;
    try {
      application = await this.views.load(entry.application_id);
    } catch (err) {
      throw new DeliveryError(
        err instanceof NotFoundException ? 'Application no longer exists' : `Could not load application: ${err}`,
        !(err instanceof NotFoundException),
      );
    }
    const data = entry.data as { from?: ApplicationStatus | null; to?: ApplicationStatus; note?: string | null };
    return {
      event_id: entry.id,
      event_type: 'application.updated',
      occurred_at: entry.created_at,
      attempt,
      data: {
        change: { from: data.from ?? null, to: data.to ?? application.status, note: data.note ?? null },
        application,
      },
    };
  }

  private async post(event: HrmsWebhookEvent): Promise<void> {
    const secret = this.config.get<string>('HRMS_INTEGRATION_API_KEY');
    if (!secret) throw new DeliveryError('HRMS_INTEGRATION_API_KEY is not configured', false);
    const base = (
      this.config.get<string>('JOB_BOARD_API_URL') ?? `http://localhost:${PORTS.systemABackend}`
    ).replace(/\/+$/, '');

    const body = JSON.stringify(event);
    let res: Response;
    try {
      res = await fetch(`${base}${JOB_BOARD_WEBHOOK_PATH}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [INTEGRATION_SIGNATURE_HEADER]: signBody(body, secret),
          [INTEGRATION_REQUEST_ID_HEADER]: event.event_id,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      const reason =
        err instanceof Error ? ((err.cause as Error | undefined)?.message ?? err.message) : String(err);
      throw new DeliveryError(`Job Board unreachable: ${reason}`, true);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // 5xx, timeouts and rate limits are worth retrying; other 4xx need a fix first.
      const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
      throw new DeliveryError(`Job Board responded ${res.status}: ${text.slice(0, 300)}`, retryable);
    }
  }
}

/** `sha256=<hex>` HMAC of the exact request body. */
export function signBody(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** 5s, 10s, 20s ... capped at 15 minutes. */
export function backoffMs(attempts: number): number {
  return Math.min(WEBHOOK_RETRY.baseDelayMs * 2 ** (attempts - 1), WEBHOOK_RETRY.maxDelayMs);
}
