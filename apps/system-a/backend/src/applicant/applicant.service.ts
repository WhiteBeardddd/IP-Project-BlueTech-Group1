import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HRMS_INTEGRATION_ROUTES,
  PORTS,
  RESUME_FORM_FIELD,
  buildPath,
  type ApplicantApplicationView,
  type ApplicantNotification,
  type JbApplicationsRow,
  type JobBoardAccount,
  type MyApplication,
  type MyApplicationDetail,
} from '@bluetech/shared';
import { AccountsService } from '../accounts/accounts.service.js';
import { validateResume, type UploadedResume } from '../common/resume-file.js';
import { HrmsClient, HrmsUnavailableException } from '../integration/hrms-client.service.js';
import { MailService } from '../integration/mail.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { ApplyBody } from './applicant.dto.js';

const NOT_FOUND = 'Application not found';
const MIRROR_COLUMNS =
  'id, hrms_application_id, job_id, job_title, department, reference_code, status, next_step_at, created_at, updated_at, last_synced_at';

/**
 * The signed-in applicant's side of recruitment. Applications are created in
 * and owned by the HRMS; the Job Board keeps a mirror for fast listing and for
 * when the HRMS is unreachable.
 */
@Injectable()
export class ApplicantService {
  private readonly logger = new Logger(ApplicantService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly accounts: AccountsService,
    private readonly hrms: HrmsClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  async apply(accountId: string, jobId: string, body: ApplyBody, file: UploadedResume | undefined): Promise<MyApplicationDetail> {
    // Validate locally first so a bad file never leaves the Job Board.
    validateResume(file);
    const existing = await this.db
      .from('applications')
      .select('id')
      .eq('applicant_id', accountId)
      .eq('job_id', jobId)
      .maybeSingle();
    if (existing.data) throw new ConflictException('You have already applied to this job');

    const account = await this.accounts.findOne(accountId);
    const contact = body.contact_number?.trim() || account.contact_number;
    const form = new FormData();
    form.set('job_id', jobId);
    form.set('applicant_ref', account.id);
    form.set('full_name', account.full_name);
    form.set('email', account.email);
    if (contact) form.set('contact_number', contact);
    if (body.cover_letter?.trim()) form.set('cover_letter', body.cover_letter.trim());
    form.set('answers', body.answers ?? '[]');
    form.set(
      RESUME_FORM_FIELD,
      new Blob([new Uint8Array(file!.buffer)], { type: file!.mimetype }),
      file!.originalname || 'resume',
    );

    const view = await this.hrms.postForm<ApplicantApplicationView>(HRMS_INTEGRATION_ROUTES.applications, form);
    const mirror = unwrap(
      await this.db
        .from('applications')
        .insert({
          applicant_id: account.id,
          hrms_application_id: view.id,
          job_id: view.job.id,
          job_title: view.job.title,
          department: view.job.department,
          reference_code: view.reference_code,
          status: view.status,
          next_step_at: view.next_step_at,
        })
        .select(MIRROR_COLUMNS)
        .single(),
    );
    if (!account.contact_number && contact) {
      await this.accounts.updateProfile(account.id, { contact_number: contact }).catch(() => undefined);
    }

    await this.notify(account.id, mirror.id, `Application sent: ${view.job.title}`, `Reference ${view.reference_code}. ${view.status_detail}`);
    void this.mail.send({
      to: { email: account.email, name: account.full_name },
      subject: `We received your application for ${view.job.title} (${view.reference_code})`,
      heading: 'Application received',
      paragraphs: [
        `Hi ${firstName(account.full_name)}, thanks for applying for ${view.job.title} (${view.job.department}).`,
        `Your reference code is ${view.reference_code}. ${view.status_detail}`,
        'You can follow every step of the process, and respond to interviews and offers, from your applications page.',
      ],
      cta: { label: 'Track your application', url: this.link(`/applications/${mirror.id}`) },
    });
    return { id: mirror.id, live: view, mirror, stale: false };
  }

  async list(accountId: string): Promise<MyApplication[]> {
    const res = await this.db
      .from('applications')
      .select(MIRROR_COLUMNS)
      .eq('applicant_id', accountId)
      .order('updated_at', { ascending: false });
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  /** Live from the HRMS (refreshing the mirror); falls back to the mirror if the HRMS is down. */
  async detail(accountId: string, id: string): Promise<MyApplicationDetail> {
    const mirror = await this.mirror(accountId, id);
    try {
      const live = await this.hrms.get<ApplicantApplicationView>(
        buildPath(HRMS_INTEGRATION_ROUTES.application, { id: mirror.hrms_application_id }),
        { applicant_ref: accountId },
      );
      return { id, live, mirror: await this.sync(mirror.id, live), stale: false };
    } catch (err) {
      if (err instanceof HrmsUnavailableException || err instanceof BadGatewayException) {
        return { id, live: null, mirror, stale: true };
      }
      throw err;
    }
  }

  async respondToOffer(accountId: string, id: string, accept: boolean): Promise<MyApplicationDetail> {
    const mirror = await this.mirror(accountId, id);
    const live = await this.hrms.post<ApplicantApplicationView>(
      buildPath(HRMS_INTEGRATION_ROUTES.offerResponse, { id: mirror.hrms_application_id }),
      { applicant_ref: accountId, accept },
    );
    return { id, live, mirror: await this.sync(mirror.id, live), stale: false };
  }

  async withdraw(accountId: string, id: string, reason?: string | null): Promise<MyApplicationDetail> {
    const mirror = await this.mirror(accountId, id);
    const live = await this.hrms.post<ApplicantApplicationView>(
      buildPath(HRMS_INTEGRATION_ROUTES.withdraw, { id: mirror.hrms_application_id }),
      { applicant_ref: accountId, reason: reason ?? null },
    );
    return { id, live, mirror: await this.sync(mirror.id, live), stale: false };
  }

  // ---------- notifications ----------

  async notifications(accountId: string): Promise<{ unread: number; items: ApplicantNotification[] }> {
    const res = await this.db
      .from('notifications')
      .select('*')
      .eq('applicant_id', accountId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (res.error) throw toHttpException(res.error);
    return { unread: res.data.filter((n) => !n.read_at).length, items: res.data };
  }

  async markRead(accountId: string): Promise<{ unread: 0 }> {
    const res = await this.db
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('applicant_id', accountId)
      .is('read_at', null);
    if (res.error) throw toHttpException(res.error);
    return { unread: 0 };
  }

  async notify(accountId: string, applicationId: string | null, title: string, body: string): Promise<void> {
    const res = await this.db
      .from('notifications')
      .insert({ applicant_id: accountId, application_id: applicationId, title, body });
    if (res.error) this.logger.warn(`Could not store notification: ${res.error.message}`);
  }

  // ---------- helpers ----------

  profile(accountId: string): Promise<JobBoardAccount> {
    return this.accounts.findOne(accountId);
  }

  private async mirror(accountId: string, id: string): Promise<JbApplicationsRow> {
    const res = await this.db
      .from('applications')
      .select('*')
      .eq('id', id)
      .eq('applicant_id', accountId)
      .maybeSingle();
    if (res.error) throw toHttpException(res.error, NOT_FOUND);
    if (!res.data) throw new NotFoundException(NOT_FOUND);
    return res.data;
  }

  /** Copies the HRMS state into the local mirror. */
  private async sync(id: string, live: ApplicantApplicationView): Promise<MyApplication> {
    return unwrap(
      await this.db
        .from('applications')
        .update(mirrorPatch(live))
        .eq('id', id)
        .select(MIRROR_COLUMNS)
        .single(),
    );
  }

  private link(path: string): string {
    const base = (this.config.get<string>('PUBLIC_APP_URL') ?? this.config.get<string>('FRONTEND_URL') ?? `http://localhost:${PORTS.systemAFrontend}`).replace(/\/+$/, '');
    return `${base}${path}`;
  }
}

export function mirrorPatch(live: ApplicantApplicationView) {
  return {
    status: live.status,
    next_step_at: live.next_step_at,
    job_title: live.job.title,
    department: live.job.department,
    last_synced_at: new Date().toISOString(),
  };
}

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? full;
}
