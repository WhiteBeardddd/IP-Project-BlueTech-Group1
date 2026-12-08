import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  APPLICATION_STATUS_LABELS,
  DEFAULT_EMPLOYMENT_STATUS,
  PORTS,
  SCHEDULED_STAGES,
  canExtendOffer,
  canHire,
  canMoveTo,
  canWithdraw,
  isFinal,
  type ApplicantApplicationView,
  type ApplicationCard,
  type ApplicationDetail,
  type ApplicationNote,
  type ApplicationStatusLookup,
  type ApplicationStatus,
  type ApplicationsRow,
  type EmployeeSummary,
  type HireResult,
  type JobsRow,
  type OfferStatus,
  type OnboardingTask,
  type Paginated,
  type ScreeningAnswer,
  type ScreeningQuestion,
} from '@bluetech/shared';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { validateResume, type UploadedResume } from '../common/resume-file.js';
import { emailLayout, MailService } from '../mail/mail.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { ApplicantViewService } from '../outbox/applicant-view.js';
import { WebhookDispatcherService } from '../outbox/webhook-dispatcher.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { RESUME_URL_TTL_SECONDS, ResumeStorageService } from '../supabase/resume-storage.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import { BCRYPT_ROUNDS } from '../users/users.service.js';
import type {
  AddNoteBody,
  ApplicationQueryDto,
  ExtendOfferBody,
  HireApplicantBody,
  MoveStageBody,
  SubmitApplicationBody,
} from './applications.dto.js';
import { JobsService, todayIso } from './jobs.service.js';

const NOT_FOUND = 'Application not found';
const STATUS_LOOKUP_COLUMNS = 'id, reference_code, status, offer_status, employee_id, updated_at';

type StatusLookupRow = Pick<
  ApplicationsRow,
  'id' | 'reference_code' | 'status' | 'offer_status' | 'employee_id' | 'updated_at'
>;

/** Maps an application row to the integration status lookup response. */
export function toStatusLookup(row: StatusLookupRow): ApplicationStatusLookup {
  return {
    application_id: row.id,
    reference_code: row.reference_code,
    status: row.status,
    status_label: APPLICATION_STATUS_LABELS[row.status],
    offer_status: row.offer_status,
    employee_id: row.employee_id,
    updated_at: row.updated_at,
  };
}
/** Crockford-style alphabet: no 0/O or 1/I/L to misread. */
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const CARD_COLUMNS =
  'id, reference_code, full_name, email, status, rating, next_step_at, offer_status, created_at, updated_at, job:jobs!inner(id, title, department)';

interface TransitionOpts {
  by?: AuthUser | null;
  actor?: 'HR' | 'APPLICANT' | 'SYSTEM';
  note?: string | null;
  visible?: boolean;
  offerStatus?: OfferStatus | null;
  nextStepAt?: string | null;
  nextStepLocation?: string | null;
}

/**
 * The recruitment pipeline. HR (Talent Acquisition / HR Manager) works it from
 * the HRMS; applicants act on it through the Job Board via the integration API.
 * Every stage change goes through transition_application(), which also queues
 * the webhook that tells the Job Board.
 */
@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly resumes: ResumeStorageService,
    private readonly jobs: JobsService,
    private readonly views: ApplicantViewService,
    private readonly dispatcher: WebhookDispatcherService,
    private readonly onboarding: OnboardingService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  /** Integration: where an application stands, by its BT- reference code. */
  async statusByReference(referenceCode: string): Promise<ApplicationStatusLookup> {
    const row = unwrap(
      await this.db
        .from('applications')
        .select(STATUS_LOOKUP_COLUMNS)
        .eq('reference_code', referenceCode.trim().toUpperCase())
        .maybeSingle(),
      NOT_FOUND,
    );
    return toStatusLookup(row);
  }

  // ======================= HR side =======================

  async list(query: ApplicationQueryDto): Promise<Paginated<ApplicationCard>> {
    const range = pageRange(query);
    let q = this.db
      .from('applications')
      .select(CARD_COLUMNS, { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(range.from, range.to);
    if (query.job_id) q = q.eq('job_id', query.job_id);
    if (query.status) q = q.eq('status', query.status);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,reference_code.ilike.%${search}%`);
    }
    return toPaginated(await q, range) as unknown as Paginated<ApplicationCard>;
  }

  async detail(id: string): Promise<ApplicationDetail> {
    const res = await this.db
      .from('applications')
      .select('*, job:jobs(id, title, department, location, screening_questions)')
      .eq('id', id)
      .maybeSingle();
    if (res.error) throw toHttpException(res.error, NOT_FOUND);
    if (!res.data) throw new NotFoundException(NOT_FOUND);
    const { job, ...row } = res.data as unknown as ApplicationsRow & {
      job: ApplicationDetail['job'];
    };

    const [events, notes, resumeUrl, employee] = await Promise.all([
      this.db.from('application_events').select('*').eq('application_id', id).order('created_at'),
      this.db
        .from('application_notes')
        .select('*')
        .eq('application_id', id)
        .order('created_at', { ascending: false }),
      this.resumes.signedUrl(row.resume_path, RESUME_URL_TTL_SECONDS).catch(() => null),
      row.employee_id
        ? this.db
            .from('employees')
            .select('id, employee_id, full_name, position, department')
            .eq('id', row.employee_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (events.error) throw toHttpException(events.error);
    if (notes.error) throw toHttpException(notes.error);

    const emails = await this.userEmails(events.data.map((e) => e.changed_by));
    const { resume_path: _path, ...rest } = row;
    return {
      ...rest,
      job,
      resume_url: resumeUrl,
      events: events.data.map((e) => ({
        ...e,
        changed_by_email: e.changed_by ? (emails.get(e.changed_by) ?? null) : null,
      })),
      notes: notes.data,
      employee: (employee.data as EmployeeSummary | null) ?? null,
    };
  }

  /** Advance (stages may be skipped) or reject. */
  async moveStage(id: string, body: MoveStageBody, user: AuthUser): Promise<ApplicationDetail> {
    const app = await this.row(id);
    if (!canMoveTo(app.status, body.to)) {
      throw new BadRequestException(explainBlockedMove(app.status, body.to));
    }
    const scheduled = SCHEDULED_STAGES.includes(body.to);
    await this.transition(app, body.to, {
      by: user,
      note: body.note?.trim() || null,
      visible: !body.internal,
      nextStepAt: scheduled ? (body.next_step_at ?? null) : null,
      nextStepLocation: scheduled ? (body.next_step_location?.trim() || null) : null,
    });
    await this.activity.log(
      body.to === 'REJECTED' ? 'application.rejected' : 'application.advanced',
      `${app.full_name} moved to ${APPLICATION_STATUS_LABELS[body.to]}`,
      { actor: user.email, entityId: id },
    );
    return this.detail(id);
  }

  /** Extends an offer (moving the applicant to OFFER), or revises one that is still pending. */
  async extendOffer(id: string, body: ExtendOfferBody, user: AuthUser): Promise<ApplicationDetail> {
    const app = await this.row(id);
    if (!canExtendOffer(app.status, app.offer_status)) {
      throw new ConflictException(
        app.status === 'OFFER'
          ? `The applicant already ${app.offer_status?.toLowerCase()} the offer`
          : `An offer can't be extended from ${APPLICATION_STATUS_LABELS[app.status]}`,
      );
    }
    const saved = await this.db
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
      .eq('status', app.status)
      .select('id')
      .maybeSingle();
    if (saved.error) throw toHttpException(saved.error);
    if (!saved.data) throw new ConflictException('The application changed in the meantime; reload');

    const revised = app.status === 'OFFER';
    await this.transition(app, 'OFFER', {
      by: user,
      note: body.note?.trim() || (revised ? 'Your offer was updated.' : null),
    });
    await this.activity.log(
      'application.offer',
      `${revised ? 'Revised offer for' : 'Offer extended to'} ${app.full_name}`,
      { actor: user.email, entityId: id },
    );
    return this.detail(id);
  }

  /**
   * HR Manager converts an accepted offer into an employee: creates the employee,
   * their salary, the onboarding checklist and an HRMS login, emails the invite
   * (Brevo), and marks the application HIRED (which notifies the Job Board).
   */
  async hire(id: string, body: HireApplicantBody, user: AuthUser): Promise<HireResult> {
    const res = await this.db.from('applications').select('*, job:jobs(*)').eq('id', id).maybeSingle();
    if (res.error) throw toHttpException(res.error);
    if (!res.data) throw new NotFoundException(NOT_FOUND);
    const { job, ...app } = res.data as unknown as ApplicationsRow & { job: JobsRow };
    if (!canHire(app.status, app.offer_status)) {
      throw new ConflictException('Only applicants who accepted an offer can be hired');
    }

    const existing = await this.db
      .from('employees')
      .select('employee_id')
      .eq('email', app.email)
      .maybeSingle();
    if (existing.data) {
      throw new ConflictException(`An employee with ${app.email} already exists (${existing.data.employee_id})`);
    }

    const dateHired = body.date_hired ?? app.offer_start_date ?? todayIso();
    const employee = unwrap(
      await this.db
        .from('employees')
        .insert({
          full_name: app.full_name,
          email: app.email,
          contact_number: app.contact_number,
          position: body.position ?? job.title,
          department: body.department ?? job.department,
          date_hired: dateHired,
          employment_status: body.employment_status ?? DEFAULT_EMPLOYMENT_STATUS,
        })
        .select()
        .single(),
    );

    let salary;
    try {
      salary = unwrap(
        await this.db
          .from('salaries')
          .insert({
            employee_id: employee.id,
            basic_salary: body.basic_salary ?? app.offer_basic_salary ?? 0,
            allowance: body.allowance ?? app.offer_allowance ?? 0,
            deductions: 0,
          })
          .select()
          .single(),
      );
      const linked = await this.db.from('applications').update({ employee_id: employee.id }).eq('id', id);
      if (linked.error) throw toHttpException(linked.error);
      const company = (await this.settings.company()).company_name;
      await this.transition(app, 'HIRED', { by: user, note: `Welcome to ${company}!` });
    } catch (err) {
      // No multi-statement transactions over PostgREST: undo the employee (cascades to salary).
      await this.db.from('applications').update({ employee_id: null }).eq('id', id);
      const rollback = await this.db.from('employees').delete().eq('id', employee.id);
      if (rollback.error) {
        this.logger.error(`Rollback failed: employee ${employee.id} left behind for application ${id}`);
      }
      throw err;
    }

    let onboarding: OnboardingTask[] = [];
    try {
      onboarding = await this.onboarding.createDefaults(employee.id, dateHired);
    } catch (err) {
      this.logger.warn(`Could not create onboarding checklist for ${employee.employee_id}: ${err}`);
    }

    const account = await this.ensureEmployeeLogin(app.email, app.full_name);
    const invite = await this.sendWelcome(app, employee.employee_id, employee.position, dateHired, account.password);
    if (account.created && invite.sent) {
      const task = onboarding.find((t) => t.category === 'Accounts' && t.title.startsWith('HRMS'));
      if (task) await this.onboarding.update(task.id, { done: true }, user).catch(() => undefined);
    }

    await this.activity.log(
      'application.hired',
      `${app.full_name} was hired as ${employee.position} (${employee.employee_id})`,
      { actor: user.email, entityId: employee.id },
    );
    return {
      application: await this.detail(id),
      employee,
      salary,
      onboarding: onboarding.length ? await this.onboarding.forEmployee(employee.id) : [],
      account_created_for: account.created ? app.email : null,
      invite_emailed: invite.sent,
      // Only shown when the invite couldn't be emailed, so HR can hand it over in person.
      temporary_password: account.created && !invite.sent ? account.password : null,
    };
  }

  async addNote(id: string, body: AddNoteBody, user: AuthUser): Promise<ApplicationNote> {
    await this.row(id);
    return unwrap(
      await this.db
        .from('application_notes')
        .insert({ application_id: id, body: body.body.trim(), author_id: user.id, author_email: user.email })
        .select()
        .single(),
    );
  }

  async rate(id: string, rating: number | null): Promise<ApplicationDetail> {
    unwrap(await this.db.from('applications').update({ rating }).eq('id', id).select('id').single(), NOT_FOUND);
    return this.detail(id);
  }

  // ======================= integration API (called by the Job Board) =======================

  async submit(body: SubmitApplicationBody, file: UploadedResume | undefined): Promise<ApplicantApplicationView> {
    const job = await this.jobs.getOpenRow(body.job_id);
    const answers = validateAnswers(job.screening_questions, parseAnswers(body.answers));
    const { ext, mime } = validateResume(file);

    const dup = await this.db
      .from('applications')
      .select('id, status, resume_path, updated_at')
      .eq('job_id', job.id)
      .eq('applicant_ref', body.applicant_ref)
      .maybeSingle();
    if (dup.error) throw toHttpException(dup.error);
    if (dup.data && dup.data.status !== 'WITHDRAWN') throw new ConflictException('You have already applied to this job');

    const resumePath = `${job.id}/${randomUUID()}${ext}`;
    await this.resumes.upload(resumePath, file!.buffer, mime);
    let saved = false;
    try {
      if (dup.data) {
        const result = await this.db.rpc('reapply_application', {
          p_application_id: dup.data.id,
          p_applicant_ref: body.applicant_ref,
          p_expected_updated_at: dup.data.updated_at,
          p_full_name: body.full_name.trim(),
          p_email: body.email.toLowerCase(),
          p_contact_number: body.contact_number?.trim() || null,
          p_cover_letter: body.cover_letter?.trim() || null,
          p_resume_path: resumePath,
          p_answers: answers,
        });
        if (result.error) throw toHttpException(result.error);
        if (!result.data?.length) throw new ConflictException('The application changed in the meantime; reload');
        saved = true;
        this.dispatcher.kick();
        await this.resumes.remove(dup.data.resume_path);
        await this.activity.log('application.reapplied', `${body.full_name.trim()} reapplied for ${job.title}`, { entityId: dup.data.id });
        return this.views.load(dup.data.id);
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await this.db
          .from('applications')
          .insert({
            job_id: job.id,
            reference_code: referenceCode(),
            applicant_ref: body.applicant_ref,
            full_name: body.full_name.trim(),
            email: body.email.toLowerCase(),
            contact_number: body.contact_number?.trim() || null,
            cover_letter: body.cover_letter?.trim() || null,
            resume_path: resumePath,
            answers,
          })
          .select('id')
          .single();
        if (res.error?.code === '23505' && res.error.message.includes('reference_code')) continue;
        if (res.error?.code === '23505') throw new ConflictException('You have already applied to this job');
        if (res.error) throw toHttpException(res.error);
        saved = true;

        await this.db.from('application_events').insert({
          application_id: res.data.id,
          from_status: null,
          to_status: 'APPLIED',
          actor: 'APPLICANT',
        });
        await this.activity.log('application.received', `${body.full_name.trim()} applied for ${job.title}`, {
          entityId: res.data.id,
        });
        return this.views.load(res.data.id);
      }
      throw new InternalServerErrorException('Could not allocate a reference code, please retry');
    } catch (err) {
      // A later history/logging failure must not delete an already attached resume.
      if (!saved) await this.resumes.remove(resumePath);
      throw err;
    }
  }

  applicantView(id: string, applicantRef: string): Promise<ApplicantApplicationView> {
    return this.views.load(id, applicantRef);
  }

  async respondToOffer(id: string, applicantRef: string, accept: boolean): Promise<ApplicantApplicationView> {
    const app = await this.row(id, applicantRef);
    if (app.status !== 'OFFER' || app.offer_status !== 'PENDING') {
      throw new ConflictException('There is no pending offer to respond to');
    }
    await this.transition(app, accept ? 'OFFER' : 'WITHDRAWN', {
      actor: 'APPLICANT',
      offerStatus: accept ? 'ACCEPTED' : 'DECLINED',
      note: accept ? 'You accepted the offer.' : 'You declined the offer.',
    });
    await this.activity.log(
      accept ? 'offer.accepted' : 'offer.declined',
      `${app.full_name} ${accept ? 'accepted' : 'declined'} the offer`,
      { entityId: id },
    );
    return this.views.load(id, applicantRef);
  }

  async withdraw(id: string, applicantRef: string, reason?: string | null): Promise<ApplicantApplicationView> {
    const app = await this.row(id, applicantRef);
    if (!canWithdraw(app.status)) throw new ConflictException('This application is already closed');
    await this.transition(app, 'WITHDRAWN', {
      actor: 'APPLICANT',
      note: reason?.trim() || 'You withdrew this application.',
    });
    await this.activity.log('application.withdrawn', `${app.full_name} withdrew their application`, {
      entityId: id,
    });
    return this.views.load(id, applicantRef);
  }

  // ======================= helpers =======================

  private async row(id: string, applicantRef?: string): Promise<ApplicationsRow> {
    let q = this.db.from('applications').select('*').eq('id', id);
    if (applicantRef !== undefined) q = q.eq('applicant_ref', applicantRef);
    const res = await q.maybeSingle();
    if (res.error) throw toHttpException(res.error, NOT_FOUND);
    if (!res.data) throw new NotFoundException(NOT_FOUND);
    return res.data;
  }

  private async transition(app: ApplicationsRow, to: ApplicationStatus, opts: TransitionOpts): Promise<void> {
    const { data, error } = await this.db.rpc('transition_application', {
      p_application_id: app.id,
      p_from: app.status,
      p_to: to,
      p_changed_by: opts.by?.id ?? null,
      p_actor: opts.actor ?? 'HR',
      p_note: opts.note ?? null,
      p_visible: opts.visible ?? true,
      p_offer_status: opts.offerStatus ?? null,
      p_next_step_at: opts.nextStepAt ?? null,
      p_next_step_location: opts.nextStepLocation ?? null,
    });
    if (error) throw toHttpException(error);
    if (!(data as unknown[] | null)?.length) {
      throw new ConflictException('The application was updated by someone else; reload');
    }
    this.dispatcher.kick();
  }

  private async userEmails(ids: (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((i): i is string => Boolean(i)))];
    if (!unique.length) return new Map();
    const res = await this.db.from('users').select('id, email').in('id', unique);
    return new Map((res.data ?? []).map((u) => [u.id, u.email]));
  }

  /** Creates an EMPLOYEE login for the new hire unless one already exists for that email. */
  private async ensureEmployeeLogin(
    email: string,
    fullName: string,
  ): Promise<{ created: boolean; password: string | null }> {
    const existing = await this.db.from('users').select('id').eq('email', email).maybeSingle();
    if (existing.data) return { created: false, password: null };
    const password = randomBytes(9).toString('base64url');
    const res = await this.db.from('users').insert({
      email,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: 'EMPLOYEE',
      full_name: fullName,
      must_change_password: true,
    });
    if (res.error) {
      this.logger.warn(`Could not create a login for ${email}: ${res.error.message}`);
      return { created: false, password: null };
    }
    return { created: true, password };
  }

  private async sendWelcome(
    app: ApplicationsRow,
    employeeCode: string,
    position: string,
    startDate: string,
    password: string | null,
  ) {
    const company = (await this.settings.company()).company_name;
    const loginUrl =
      this.config.get<string>('SYSTEM_B_FRONTEND_URL')?.replace(/\/+$/, '') ??
      this.config.get<string>('FRONTEND_URL')?.replace(/\/+$/, '') ??
      `http://localhost:${PORTS.systemBFrontend}`;
    const lines = [
      `Hi ${app.full_name.split(' ')[0]}, welcome to ${company}! You start as ${position} on ${startDate}.`,
      `Your employee ID is ${employeeCode}.`,
      password
        ? `Sign in to the employee portal with ${app.email} and this temporary password: ${password}. You will be asked to change it.`
        : `Sign in to the employee portal with your existing ${app.email} account.`,
      'There you can see your profile, attendance, payslips and your onboarding checklist (documents, government IDs and equipment to prepare).',
    ];
    return this.mail.send({
      to: { email: app.email, name: app.full_name },
      subject: `Welcome to ${company}: your employee account`,
      text: [...lines, `Sign in: ${loginUrl}/login`].join('\n\n'),
      html: emailLayout(company, `Welcome aboard, ${app.full_name.split(' ')[0]}!`, lines, {
        label: 'Open the employee portal',
        url: `${loginUrl}/login`,
      }),
    });
  }
}

// ---------- pure helpers (exported for tests) ----------

export function referenceCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `BT-${code}`;
}

export function parseAnswers(raw: string | undefined): ScreeningAnswer[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error();
    return parsed.map((a) => {
      const item = a as Partial<ScreeningAnswer>;
      if (typeof item.question_id !== 'string' || typeof item.answer !== 'string') throw new Error();
      return { question_id: item.question_id, answer: item.answer };
    });
  } catch {
    throw new BadRequestException('answers must be a JSON array of { question_id, answer }');
  }
}

/** Checks answers against the job's questions; returns them in question order. */
export function validateAnswers(questions: ScreeningQuestion[], answers: ScreeningAnswer[]): ScreeningAnswer[] {
  const byId = new Map<string, string>();
  for (const a of answers) {
    if (!questions.some((q) => q.id === a.question_id)) {
      throw new BadRequestException(`Unknown screening question "${a.question_id}"`);
    }
    if (byId.has(a.question_id)) throw new BadRequestException(`Question "${a.question_id}" was answered twice`);
    byId.set(a.question_id, a.answer.trim().slice(0, 4000));
  }
  const missing = questions.filter((q) => q.required && !byId.get(q.id));
  if (missing.length) {
    throw new BadRequestException(
      `Please answer the required question(s): ${missing.map((q) => `"${q.prompt}"`).join(', ')}`,
    );
  }
  return questions.filter((q) => byId.get(q.id)).map((q) => ({ question_id: q.id, answer: byId.get(q.id)! }));
}

export function explainBlockedMove(from: ApplicationStatus, to: ApplicationStatus): string {
  if (isFinal(from)) return `This application is already ${APPLICATION_STATUS_LABELS[from]}`;
  if (to === 'OFFER') return 'Use "Extend offer" to move an applicant to the Offer stage';
  if (to === 'HIRED') return 'Use "Hire" once the applicant has accepted the offer';
  if (to === 'WITHDRAWN') return 'Only the applicant can withdraw';
  return `Applicants only move forward; ${APPLICATION_STATUS_LABELS[from]} is already past ${APPLICATION_STATUS_LABELS[to]}`;
}
