import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  APPLICANT_STATUS_COPY,
  JOB_BOARD_WEBHOOK_PATH,
  PORTS,
  type ApplicantApplicationView,
  type ApplicationStatus,
  type HrmsWebhookEvent,
  type WebhookAck,
  type WebhookInboxEntry,
} from '@bluetech/shared';
import { firstName, mirrorPatch } from '../applicant/applicant.service.js';
import { IntegrationLogService } from '../integration/integration-log.service.js';
import { MailService } from '../integration/mail.service.js';
import { PortalService } from '../portal/portal.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException } from '../supabase/supabase-error.js';

/** Stage changes worth an email (the applicant's own actions are not). */
const EMAIL_ON: readonly ApplicationStatus[] = [
  'SCREENING',
  'INITIAL_INTERVIEW',
  'TECHNICAL_EXAM',
  'FINAL_INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED',
];

/**
 * Receives HRMS -> Job Board webhooks. Each event is verified (HMAC over the raw
 * body), applied at most once (webhook_inbox keyed by the HRMS outbox id), then
 * mirrored locally, turned into an in-app notification and emailed via Brevo.
 */
@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly portal: PortalService,
    private readonly mail: MailService,
    private readonly log: IntegrationLogService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  async receive(rawBody: Buffer | undefined, signature: string | undefined, event: HrmsWebhookEvent): Promise<WebhookAck> {
    const started = Date.now();
    const record = (ok: boolean, status: number, error?: string) =>
      this.log.record({
        direction: 'INBOUND',
        target: 'HRMS',
        method: 'POST',
        path: `${JOB_BOARD_WEBHOOK_PATH} (${event?.event_type ?? 'unknown'})`,
        status_code: status,
        ok,
        duration_ms: Date.now() - started,
        error: error ?? null,
      });

    const secret = this.config.get<string>('HRMS_INTEGRATION_API_KEY');
    if (!secret || !rawBody || !verifySignature(rawBody, signature, secret)) {
      record(false, 401, 'Invalid or missing signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const inserted = await this.db
      .from('webhook_inbox')
      .insert({ event_id: event.event_id, event_type: event.event_type, payload: event });
    if (inserted.error?.code === '23505') {
      const prior = await this.db.from('webhook_inbox').select('processed_at').eq('event_id', event.event_id).single();
      if (prior.data?.processed_at) {
        record(true, 200, 'Duplicate delivery ignored');
        return { received: true, duplicate: true };
      }
    } else if (inserted.error) {
      record(false, 500, inserted.error.message);
      throw toHttpException(inserted.error);
    }

    try {
      await this.apply(event);
      await this.db
        .from('webhook_inbox')
        .update({ processed_at: new Date().toISOString(), error: null })
        .eq('event_id', event.event_id);
      record(true, 200);
      return { received: true, duplicate: false };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.db.from('webhook_inbox').update({ error: message.slice(0, 1000) }).eq('event_id', event.event_id);
      record(false, 500, message);
      // A 5xx makes the HRMS retry later with backoff.
      throw err;
    }
  }

  async inbox(limit = 50): Promise<WebhookInboxEntry[]> {
    const res = await this.db.from('webhook_inbox').select('*').order('received_at', { ascending: false }).limit(limit);
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  private async apply(event: HrmsWebhookEvent): Promise<void> {
    const view = event.data.application;
    const change = event.data.change;

    // Applicant ref is our own account id.
    const account = await this.db
      .from('accounts')
      .select('id, email, full_name')
      .eq('id', view.applicant_ref)
      .is('archived_at', null)
      .maybeSingle();
    if (account.error) throw toHttpException(account.error);
    if (!account.data) {
      this.logger.warn(`Webhook for unknown applicant ${view.applicant_ref}; acknowledged without changes`);
      return;
    }

    const existing = await this.db
      .from('applications')
      .select('id')
      .eq('hrms_application_id', view.id)
      .maybeSingle();
    let mirrorId = existing.data?.id;
    if (mirrorId) {
      const res = await this.db.from('applications').update(mirrorPatch(view)).eq('id', mirrorId);
      if (res.error) throw toHttpException(res.error);
    } else {
      const res = await this.db
        .from('applications')
        .insert({
          applicant_id: account.data.id,
          hrms_application_id: view.id,
          job_id: view.job.id,
          reference_code: view.reference_code,
          ...mirrorPatch(view),
        })
        .select('id')
        .single();
      if (res.error) throw toHttpException(res.error);
      mirrorId = res.data.id;
    }

    // Jobs may have changed on the HRMS side too (e.g. a hire fills the last opening).
    this.portal.invalidate();

    const message = describeChange(change.to, view, change.note);
    await this.db.from('notifications').insert({
      applicant_id: account.data.id,
      application_id: mirrorId,
      title: message.title,
      body: message.body,
    });

    const applicantAction = change.to === 'WITHDRAWN' || (change.to === 'OFFER' && view.offer?.status !== 'PENDING');
    if (EMAIL_ON.includes(change.to) && !applicantAction) {
      void this.mail.send({
        to: { email: account.data.email, name: account.data.full_name },
        subject: `${message.title} (${view.reference_code})`,
        heading: message.title,
        paragraphs: [`Hi ${firstName(account.data.full_name)},`, message.body],
        cta: { label: 'View your application', url: this.link(`/applications/${mirrorId}`) },
      });
    }
  }

  private link(path: string): string {
    const base = (
      this.config.get<string>('PUBLIC_APP_URL') ??
      this.config.get<string>('FRONTEND_URL') ??
      `http://localhost:${PORTS.systemAFrontend}`
    ).replace(/\/+$/, '');
    return `${base}${path}`;
  }
}

/** `sha256=<hex>` HMAC of the raw body, compared in constant time. */
export function verifySignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(rawBody).digest('hex'));
  const provided = Buffer.from(header.slice('sha256='.length));
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

/** Notification and email wording for a stage change. */
export function describeChange(
  to: ApplicationStatus,
  view: ApplicantApplicationView,
  note: string | null,
): { title: string; body: string } {
  const job = view.job.title;
  const copy = APPLICANT_STATUS_COPY[to];
  let title = `${copy.label}: ${job}`;
  let body = copy.detail;

  if (to === 'OFFER' && view.offer) {
    if (view.offer.status === 'ACCEPTED') {
      title = `Offer accepted: ${job}`;
      body = 'You accepted the offer. HR will finalise your hiring and email your employee login.';
    } else if (view.offer.status === 'PENDING') {
      const pay = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(
        view.offer.basic_salary + view.offer.allowance,
      );
      body = `${copy.detail} Monthly package: ${pay}${view.offer.start_date ? `, starting ${view.offer.start_date}` : ''}.`;
    }
  }
  if (view.next_step_at && (to === 'INITIAL_INTERVIEW' || to === 'TECHNICAL_EXAM' || to === 'FINAL_INTERVIEW')) {
    const when = new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'Asia/Manila',
    }).format(new Date(view.next_step_at));
    body += ` Scheduled for ${when}${view.next_step_location ? ` at ${view.next_step_location}` : ''}.`;
  }
  if (note) body += ` Note from the team: ${note}`;
  return { title, body };
}
