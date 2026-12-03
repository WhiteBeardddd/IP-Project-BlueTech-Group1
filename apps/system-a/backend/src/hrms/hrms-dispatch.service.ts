import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  INTEGRATION_API_KEY_HEADER,
  PORTS,
  RECOMMEND_CANDIDATE_EVENT,
  RECOMMEND_CANDIDATE_PATH,
  RECOMMEND_CANDIDATE_VERSION,
  RECOMMEND_RETRY,
  type ApplicationsRow,
  type ApplicationsUpdate,
  type HrmsSync,
  type RecommendCandidatePayload,
  type RecommendCandidateResponse,
} from '@bluetech/shared';
import { HRMS_RESUME_URL_TTL_SECONDS, ResumeStorageService } from '../supabase/resume-storage.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';

/** How long a claimed row is reserved for the sender before others may retry it. */
const CLAIM_LEASE_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
const SWEEP_BATCH = 20;
const DEFAULT_SWEEP_INTERVAL_MS = 15_000;

type ClaimedApplication = ApplicationsRow & {
  job: {
    id: string;
    title: string;
    department: string;
    recruiter: { full_name: string; email: string } | null;
  } | null;
};

export class DispatchError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/**
 * Delivers "Recommended for Hire" applicants to System B (POST /candidates/recommend).
 *
 * The applications table doubles as an outbox: a row is due while
 * hrms_sync_status != SENT and hrms_next_attempt_at <= now. Entering
 * RECOMMENDED_FOR_HIRE makes it due (see transition_application in SQL), the
 * caller fires an immediate attempt, and a periodic sweep retries failures with
 * exponential backoff, so nothing is lost if System B or this process is down.
 * System B is idempotent on application_id, so a repeated delivery is harmless.
 */
@Injectable()
export class HrmsDispatchService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HrmsDispatchService.name);
  private timer?: NodeJS.Timeout;
  private sweeping = false;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly resumes: ResumeStorageService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  onApplicationBootstrap() {
    const interval = Number(this.config.get('HRMS_SYNC_INTERVAL_MS') ?? DEFAULT_SWEEP_INTERVAL_MS);
    if (interval > 0) {
      this.timer = setInterval(() => void this.sweep(), interval);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Retries every due delivery. Returns how many were attempted. */
  async sweep(): Promise<number> {
    if (this.sweeping) return 0;
    this.sweeping = true;
    try {
      const { data, error } = await this.db
        .from('applications')
        .select('id')
        .eq('status', 'RECOMMENDED_FOR_HIRE')
        .neq('hrms_sync_status', 'SENT')
        .lte('hrms_next_attempt_at', new Date().toISOString())
        .order('hrms_next_attempt_at', { ascending: true })
        .limit(SWEEP_BATCH);
      if (error) {
        this.logger.error(`HRMS sweep query failed: ${error.message}`);
        return 0;
      }
      for (const { id } of data) await this.dispatch(id);
      return data.length;
    } finally {
      this.sweeping = false;
    }
  }

  /**
   * Attempts one delivery if the application is due. Never throws: the outcome
   * is recorded on the row. Returns the new sync state, or null if not due.
   */
  async dispatch(applicationId: string): Promise<HrmsSync | null> {
    const claimed = await this.claim(applicationId);
    if (!claimed) return null;

    const attempts = claimed.hrms_sync_attempts + 1;
    const attemptedAt = new Date();
    let patch: ApplicationsUpdate;
    try {
      const response = await this.send(await this.buildPayload(claimed));
      patch = {
        hrms_sync_status: 'SENT',
        hrms_candidate_id: response.candidate_id,
        hrms_last_error: null,
        hrms_next_attempt_at: null,
      };
      this.logger.log(
        `Sent ${claimed.reference_code} to HRMS as candidate ${response.candidate_id}` +
          (response.duplicate ? ' (already received)' : ''),
      );
    } catch (err) {
      const error =
        err instanceof DispatchError ? err : new DispatchError(String(err), true);
      const retry = error.retryable && attempts < RECOMMEND_RETRY.maxAttempts;
      patch = {
        hrms_sync_status: 'FAILED',
        hrms_last_error: error.message.slice(0, 1000),
        // Measured from now, not attemptedAt: a slow failure must not schedule a retry in the past.
        hrms_next_attempt_at: retry
          ? new Date(Date.now() + backoffMs(attempts)).toISOString()
          : null,
      };
      this.logger.warn(
        `HRMS delivery of ${claimed.reference_code} failed (attempt ${attempts}): ${error.message}` +
          (retry ? `; retrying at ${patch.hrms_next_attempt_at}` : '; giving up until resent'),
      );
    }

    const { data, error } = await this.db
      .from('applications')
      .update({
        ...patch,
        hrms_sync_attempts: attempts,
        hrms_last_attempt_at: attemptedAt.toISOString(),
      })
      .eq('id', applicationId)
      .select()
      .single();
    if (error) {
      this.logger.error(`Could not record HRMS sync result for ${applicationId}: ${error.message}`);
      return null;
    }
    return toHrmsSync(data);
  }

  /** Recruiter-triggered retry: resets the attempt budget and sends now. */
  async resend(applicationId: string): Promise<HrmsSync | null> {
    const { error } = await this.db
      .from('applications')
      .update({ hrms_sync_attempts: 0, hrms_next_attempt_at: new Date().toISOString() })
      .eq('id', applicationId)
      .eq('status', 'RECOMMENDED_FOR_HIRE')
      .neq('hrms_sync_status', 'SENT');
    if (error) {
      this.logger.error(`Could not queue resend for ${applicationId}: ${error.message}`);
      return null;
    }
    return this.dispatch(applicationId);
  }

  /** Atomically reserves a due row so concurrent senders don't double-send. */
  private async claim(applicationId: string): Promise<ClaimedApplication | null> {
    const now = Date.now();
    const { data, error } = await this.db
      .from('applications')
      .update({ hrms_next_attempt_at: new Date(now + CLAIM_LEASE_MS).toISOString() })
      .eq('id', applicationId)
      .eq('status', 'RECOMMENDED_FOR_HIRE')
      .neq('hrms_sync_status', 'SENT')
      .lte('hrms_next_attempt_at', new Date(now).toISOString())
      .select('*, job:jobs(id, title, department, recruiter:accounts(full_name, email))')
      .maybeSingle();
    if (error) {
      this.logger.error(`Could not claim ${applicationId} for HRMS delivery: ${error.message}`);
      return null;
    }
    return data as ClaimedApplication | null;
  }

  async buildPayload(app: ClaimedApplication): Promise<RecommendCandidatePayload> {
    if (!app.job) throw new DispatchError('Job for this application no longer exists', false);
    if (app.offer_status !== 'ACCEPTED' || app.offer_basic_salary === null) {
      throw new DispatchError('Application has no accepted offer', false);
    }
    let resumeUrl: string | null = null;
    try {
      resumeUrl = await this.resumes.signedUrl(app.resume_path, HRMS_RESUME_URL_TTL_SECONDS);
    } catch {
      throw new DispatchError('Could not generate a resume link', true);
    }

    return {
      event: RECOMMEND_CANDIDATE_EVENT,
      version: RECOMMEND_CANDIDATE_VERSION,
      sent_at: new Date().toISOString(),
      source: {
        system: 'job-board',
        application_id: app.id,
        reference_code: app.reference_code,
        job_id: app.job.id,
      },
      candidate: {
        full_name: app.full_name,
        email: app.email,
        contact_number: app.contact_number,
        resume_url: resumeUrl,
      },
      position: { title: app.job.title, department: app.job.department },
      offer: {
        basic_salary: app.offer_basic_salary,
        allowance: app.offer_allowance ?? 0,
        start_date: app.offer_start_date,
      },
      recruiter: {
        name: app.job.recruiter?.full_name ?? 'Unknown recruiter',
        email: app.job.recruiter?.email ?? 'unknown@invalid',
      },
      notes: null,
    };
  }

  private async send(payload: RecommendCandidatePayload): Promise<RecommendCandidateResponse> {
    const apiKey = this.config.get<string>('HRMS_INTEGRATION_API_KEY');
    if (!apiKey) throw new DispatchError('HRMS_INTEGRATION_API_KEY is not configured', false);
    const baseUrl = (
      this.config.get<string>('HRMS_API_URL') ?? `http://localhost:${PORTS.systemBBackend}`
    ).replace(/\/+$/, '');

    let res: Response;
    try {
      res = await fetch(`${baseUrl}${RECOMMEND_CANDIDATE_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [INTEGRATION_API_KEY_HEADER]: apiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      const reason = err instanceof Error ? (err.cause as Error | undefined)?.message ?? err.message : String(err);
      throw new DispatchError(`HRMS unreachable: ${reason}`, true);
    }

    const text = await res.text();
    if (!res.ok) {
      // 5xx, timeouts and rate limits are worth retrying; other 4xx need a fix first.
      const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
      throw new DispatchError(`HRMS responded ${res.status}: ${text.slice(0, 300)}`, retryable);
    }
    try {
      const body = JSON.parse(text) as RecommendCandidateResponse;
      if (!body.candidate_id) throw new Error('missing candidate_id');
      return body;
    } catch {
      throw new DispatchError(`HRMS returned an unexpected body: ${text.slice(0, 300)}`, true);
    }
  }
}

/** 2s, 4s, 8s, 16s ... after the 1st, 2nd, 3rd, 4th failure. */
export function backoffMs(attempts: number): number {
  return RECOMMEND_RETRY.baseDelayMs * 2 ** (attempts - 1);
}

export function toHrmsSync(row: ApplicationsRow): HrmsSync {
  return {
    status: row.hrms_sync_status,
    candidate_id: row.hrms_candidate_id,
    attempts: row.hrms_sync_attempts,
    last_error: row.hrms_last_error,
    last_attempt_at: row.hrms_last_attempt_at,
  };
}
