import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  APPLICATION_STATUS_LABELS,
  PORTS,
  canTransition,
  isClosed,
  nextStage,
  type Application,
  type ApplicationCard,
  type ApplicationStatus,
  type ApplicationStatusView,
  type ApplicationsRow,
  type HrmsSync,
  type OfferStatus,
  type Paginated,
  type ScreeningAnswer,
  type ScreeningQuestion,
  type StageChange,
  type SubmitApplicationResponse,
} from '@bluetech/shared';
import { HrmsDispatchService, toHrmsSync } from '../hrms/hrms-dispatch.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import {
  RECRUITER_RESUME_URL_TTL_SECONDS,
  ResumeStorageService,
} from '../supabase/resume-storage.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type {
  ApplicationQueryDto,
  ExtendOfferBody,
  MoveStageBody,
  ScreeningAnswerBody,
  SubmitApplicationBody,
} from './applications.dto.js';
import { validateResume, type UploadedResume } from './resume-file.js';

const NOT_FOUND = 'Application not found';
const STATUS_NOT_FOUND = 'No application matches this status link';
/** Crockford-style alphabet: no 0/O or 1/I/L to misread. */
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 32 random bytes, base64url. */
const STATUS_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type StatusRow = ApplicationsRow & {
  job: { title: string; recruiter: { company_name: string | null } | null } | null;
};
type CardRow = Pick<
  ApplicationsRow,
  'id' | 'reference_code' | 'full_name' | 'email' | 'status' | 'updated_at'
> & { job: { title: string } | null };

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly resumes: ResumeStorageService,
    private readonly jobs: JobsService,
    private readonly hrms: HrmsDispatchService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  // ================= public (applicants, no login) =================

  async apply(
    jobId: string,
    body: SubmitApplicationBody,
    file: UploadedResume | undefined,
  ): Promise<SubmitApplicationResponse> {
    const job = await this.jobs.getOpenForApplication(jobId);
    const answers = validateAnswers(job.screening_questions, body.answers);
    const { ext, mime } = validateResume(file);
    const email = body.email.toLowerCase();

    // Cheap check before uploading; the unique index is the real guarantee.
    const existing = await this.db
      .from('applications')
      .select('id')
      .eq('job_id', jobId)
      .eq('email', email)
      .maybeSingle();
    if (existing.error) throw toHttpException(existing.error);
    if (existing.data) throw new ConflictException('You have already applied to this job');

    const resumePath = `${jobId}/${randomUUID()}${ext}`;
    await this.resumes.upload(resumePath, file!.buffer, mime);
    const token = randomBytes(32).toString('base64url');

    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const reference_code = referenceCode();
        const res = await this.db
          .from('applications')
          .insert({
            job_id: jobId,
            reference_code,
            status_token_hash: hashToken(token),
            full_name: body.full_name.trim(),
            email,
            contact_number: body.contact_number?.trim() || null,
            resume_path: resumePath,
            answers,
          })
          .select('reference_code')
          .single();
        if (!res.error) return { reference_code, status_url: this.statusUrl(token) };
        if (res.error.code === '23505' && res.error.message.includes('reference_code')) continue;
        if (res.error.code === '23505') {
          throw new ConflictException('You have already applied to this job');
        }
        throw toHttpException(res.error);
      }
      throw new InternalServerErrorException('Could not allocate a reference code, please retry');
    } catch (err) {
      await this.resumes.remove(resumePath);
      throw err;
    }
  }

  async statusView(token: string): Promise<ApplicationStatusView> {
    return toStatusView(await this.findByToken(token));
  }

  /**
   * Accepting flags the applicant RECOMMENDED_FOR_HIRE and starts the hand-off
   * to System B; declining closes the application as WITHDRAWN.
   */
  async respondToOffer(token: string, accept: boolean): Promise<ApplicationStatusView> {
    const app = await this.findByToken(token);
    if (app.status !== 'OFFER' || app.offer_status !== 'PENDING') {
      throw new ConflictException('There is no pending offer to respond to');
    }
    await this.transition(app.id, 'OFFER', accept ? 'RECOMMENDED_FOR_HIRE' : 'WITHDRAWN', {
      note: accept ? 'Applicant accepted the offer' : 'Applicant declined the offer',
      offerStatus: accept ? 'ACCEPTED' : 'DECLINED',
    });
    // Don't make the applicant wait on System B; the sweep retries on failure.
    if (accept) void this.hrms.dispatch(app.id);
    return this.statusView(token);
  }

  // ================= recruiter =================

  async listForRecruiter(
    recruiterId: string,
    query: ApplicationQueryDto,
  ): Promise<Paginated<ApplicationCard>> {
    const range = pageRange(query);
    let q = this.db
      .from('applications')
      .select('id, reference_code, full_name, email, status, updated_at, job:jobs!inner(title, recruiter_id)', {
        count: 'exact',
      })
      .eq('job.recruiter_id', recruiterId)
      .order('updated_at', { ascending: false })
      .range(range.from, range.to);
    if (query.job_id) q = q.eq('job_id', query.job_id);
    if (query.status) q = q.eq('status', query.status);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,reference_code.ilike.%${search}%`,
      );
    }
    const page = toPaginated(await q, range) as unknown as Paginated<CardRow>;
    return {
      ...page,
      data: page.data.map(({ job, ...card }) => ({ ...card, job_title: job?.title ?? '' })),
    };
  }

  async getForRecruiter(recruiterId: string, id: string): Promise<Application> {
    return this.toApplication(await this.loadOwned(recruiterId, id));
  }

  async moveStage(recruiterId: string, id: string, body: MoveStageBody): Promise<Application> {
    const app = await this.loadOwned(recruiterId, id);
    if (!canTransition(app.status, body.to, app.offer_status)) {
      throw new BadRequestException(explainBlockedMove(app.status, body.to, app.offer_status));
    }
    await this.transition(app.id, app.status, body.to, { by: recruiterId, note: body.note });
    // Recruiters see the delivery result straight away (10 s timeout at most).
    if (body.to === 'RECOMMENDED_FOR_HIRE') await this.hrms.dispatch(app.id);
    return this.getForRecruiter(recruiterId, id);
  }

  /** Extends (or revises a still-pending) offer. The application must be at OFFER. */
  async extendOffer(recruiterId: string, id: string, body: ExtendOfferBody): Promise<Application> {
    const app = await this.loadOwned(recruiterId, id);
    if (app.status !== 'OFFER') {
      throw new ConflictException('Move the application to the Offer stage first');
    }
    if (app.offer_status === 'ACCEPTED' || app.offer_status === 'DECLINED') {
      throw new ConflictException(`The applicant already ${app.offer_status.toLowerCase()} the offer`);
    }
    const res = await this.db
      .from('applications')
      .update({
        offer_basic_salary: body.basic_salary,
        offer_allowance: body.allowance ?? 0,
        offer_start_date: body.start_date ?? null,
        offer_status: 'PENDING',
        offer_extended_at: new Date().toISOString(),
        offer_responded_at: null,
      })
      .eq('id', id)
      .eq('status', 'OFFER')
      .or('offer_status.is.null,offer_status.eq.PENDING')
      .select('id')
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    if (!res.data) throw new ConflictException('The applicant responded in the meantime; reload');
    return this.getForRecruiter(recruiterId, id);
  }

  /** Manual retry of the hand-off, e.g. after fixing System B's API key. */
  async resendToHrms(recruiterId: string, id: string): Promise<HrmsSync> {
    const app = await this.loadOwned(recruiterId, id);
    if (app.status !== 'RECOMMENDED_FOR_HIRE') {
      throw new ConflictException('Only applicants Recommended for Hire are sent to HRMS');
    }
    if (app.hrms_sync_status === 'SENT') {
      throw new ConflictException(`Already delivered to HRMS (candidate ${app.hrms_candidate_id})`);
    }
    return (await this.hrms.resend(id)) ?? toHrmsSync((await this.loadOwned(recruiterId, id)));
  }

  // ================= helpers =================

  private async findByToken(token: string): Promise<StatusRow> {
    if (!STATUS_TOKEN_PATTERN.test(token)) throw new NotFoundException(STATUS_NOT_FOUND);
    const row = unwrap(
      await this.db
        .from('applications')
        .select('*, job:jobs(title, recruiter:accounts(company_name))')
        .eq('status_token_hash', hashToken(token))
        .maybeSingle(),
      STATUS_NOT_FOUND,
    );
    return row as unknown as StatusRow;
  }

  /** 404 unless the application belongs to one of this recruiter's jobs. */
  private async loadOwned(recruiterId: string, id: string): Promise<ApplicationsRow> {
    const row = unwrap(
      await this.db
        .from('applications')
        .select('*, job:jobs!inner(recruiter_id)')
        .eq('id', id)
        .eq('job.recruiter_id', recruiterId)
        .maybeSingle(),
      NOT_FOUND,
    );
    const { job: _job, ...app } = row as unknown as ApplicationsRow & { job: unknown };
    return app;
  }

  private async transition(
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
    opts: { by?: string; note?: string; offerStatus?: OfferStatus } = {},
  ): Promise<ApplicationsRow> {
    const { data, error } = await this.db.rpc('transition_application', {
      p_application_id: id,
      p_from: from,
      p_to: to,
      p_changed_by: opts.by ?? null,
      p_note: opts.note ?? null,
      p_offer_status: opts.offerStatus ?? null,
    });
    if (error) throw toHttpException(error);
    const row = (data as ApplicationsRow[] | null)?.[0];
    if (!row) throw new ConflictException('The application was updated by someone else; reload');
    return row;
  }

  private async toApplication(row: ApplicationsRow): Promise<Application> {
    const [history, resumeUrl] = await Promise.all([
      this.db
        .from('application_stage_changes')
        .select('from_status, to_status, changed_by, note, changed_at')
        .eq('application_id', row.id)
        .order('changed_at', { ascending: true }),
      this.resumes.signedUrl(row.resume_path, RECRUITER_RESUME_URL_TTL_SECONDS),
    ]);
    if (history.error) throw toHttpException(history.error);

    return {
      id: row.id,
      job_id: row.job_id,
      reference_code: row.reference_code,
      full_name: row.full_name,
      email: row.email,
      contact_number: row.contact_number,
      resume_url: resumeUrl,
      answers: row.answers,
      status: row.status,
      stage_history: history.data.map(
        (h): StageChange => ({
          from: h.from_status,
          to: h.to_status,
          changed_by: h.changed_by,
          note: h.note,
          changed_at: h.changed_at,
        }),
      ),
      offer:
        row.offer_status && row.offer_basic_salary !== null
          ? {
              basic_salary: row.offer_basic_salary,
              allowance: row.offer_allowance ?? 0,
              start_date: row.offer_start_date,
              status: row.offer_status,
              extended_at: row.offer_extended_at ?? row.updated_at,
              responded_at: row.offer_responded_at,
            }
          : null,
      hrms_sync: toHrmsSync(row),
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  private statusUrl(token: string): string {
    const base =
      this.config.get<string>('PUBLIC_APP_URL') ??
      this.config.get<string>('FRONTEND_URL') ??
      `http://localhost:${PORTS.systemAFrontend}`;
    return `${base.replace(/\/+$/, '')}/applications/status/${token}`;
  }
}

// ---------- pure helpers (exported for tests) ----------

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function referenceCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `BT-${code}`;
}

/** Checks answers against the job's questions; returns them in question order. */
export function validateAnswers(
  questions: ScreeningQuestion[],
  answers: ScreeningAnswerBody[],
): ScreeningAnswer[] {
  const byId = new Map<string, string>();
  for (const a of answers) {
    if (!questions.some((q) => q.id === a.question_id)) {
      throw new BadRequestException(`Unknown screening question "${a.question_id}"`);
    }
    if (byId.has(a.question_id)) {
      throw new BadRequestException(`Question "${a.question_id}" was answered twice`);
    }
    byId.set(a.question_id, a.answer.trim());
  }
  const missing = questions.filter((q) => q.required && !byId.get(q.id));
  if (missing.length) {
    throw new BadRequestException(
      `Please answer the required question(s): ${missing.map((q) => `"${q.prompt}"`).join(', ')}`,
    );
  }
  return questions
    .filter((q) => byId.get(q.id))
    .map((q) => ({ question_id: q.id, answer: byId.get(q.id)! }));
}

export function explainBlockedMove(
  from: ApplicationStatus,
  to: ApplicationStatus,
  offerStatus: OfferStatus | null,
): string {
  if (isClosed(from)) return `This application is already ${APPLICATION_STATUS_LABELS[from]}`;
  if (from === 'RECOMMENDED_FOR_HIRE') return 'This applicant was already recommended for hire';
  if (to === 'RECOMMENDED_FOR_HIRE' && from === 'OFFER' && offerStatus !== 'ACCEPTED') {
    return 'The applicant must accept the offer first';
  }
  const next = nextStage(from);
  return `From ${APPLICATION_STATUS_LABELS[from]} the next stage is ${
    next ? APPLICATION_STATUS_LABELS[next] : 'none'
  } (or reject / withdraw)`;
}

function toStatusView(row: StatusRow): ApplicationStatusView {
  return {
    reference_code: row.reference_code,
    job_title: row.job?.title ?? '',
    company_name: row.job?.recruiter?.company_name ?? '',
    status: row.status,
    status_label: APPLICATION_STATUS_LABELS[row.status],
    offer:
      row.offer_status && row.offer_basic_salary !== null
        ? {
            basic_salary: row.offer_basic_salary,
            allowance: row.offer_allowance ?? 0,
            start_date: row.offer_start_date,
            status: row.offer_status,
          }
        : null,
    submitted_at: row.created_at,
    updated_at: row.updated_at,
  };
}
