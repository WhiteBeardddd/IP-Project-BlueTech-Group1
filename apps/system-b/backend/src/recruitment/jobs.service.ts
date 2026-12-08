import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  isFinal,
  type CompanyProfile,
  type Job,
  type JobsRow,
  type JobStatus,
  type Paginated,
  type PublicJob,
  type PublicJobDetail,
} from '@bluetech/shared';
import { ActivityService } from '../activity/activity.service.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SettingsService } from '../settings/settings.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { CreateJobBody, JobQueryDto, PublicJobQueryDto, UpdateJobBody } from './jobs.dto.js';

const NOT_FOUND = 'Job not found';
const PUBLIC_COLUMNS =
  'id, title, department, location, work_setup, employment_type, summary, salary_min, salary_max, openings, published_at, closes_at';

@Injectable()
export class JobsService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly settings: SettingsService,
    private readonly activity: ActivityService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  // ================= HR (Talent Acquisition) =================

  async findAll(query: JobQueryDto): Promise<Paginated<Job>> {
    const range = pageRange(query);
    let q = this.db
      .from('jobs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    if (query.status) q = q.eq('status', query.status);
    if (query.department) q = q.eq('department', query.department);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) q = q.or(`title.ilike.%${search}%,location.ilike.%${search}%`);
    const page = toPaginated(await q, range);
    return { ...page, data: await this.withCounts(page.data) };
  }

  async findOne(id: string): Promise<Job> {
    const row = unwrap(await this.db.from('jobs').select('*').eq('id', id).single(), NOT_FOUND);
    return (await this.withCounts([row]))[0];
  }

  async create(body: CreateJobBody, actor: { id: string; email: string }): Promise<Job> {
    assertSalaryRange(body.salary_min, body.salary_max);
    const created = unwrap(
      await this.db
        .from('jobs')
        .insert({ ...clean(body), status: 'DRAFT', created_by: actor.id })
        .select()
        .single(),
    );
    await this.activity.log('job.created', `Job "${created.title}" was drafted`, {
      actor: actor.email,
      entityId: created.id,
    });
    return { ...created, applicant_count: 0, active_count: 0 };
  }

  async update(id: string, body: UpdateJobBody): Promise<Job> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const current = await this.findOne(id);
    assertSalaryRange(body.salary_min ?? current.salary_min, body.salary_max ?? current.salary_max);
    if (body.screening_questions && current.applicant_count > 0) {
      throw new ConflictException('Screening questions are locked once people have applied');
    }
    unwrap(await this.db.from('jobs').update(clean(body)).eq('id', id).select('id').single(), NOT_FOUND);
    return this.findOne(id);
  }

  /** DRAFT -> OPEN publishes to the Job Board; OPEN -> CLOSED stops new applications. */
  async setStatus(id: string, status: JobStatus, actor: string): Promise<Job> {
    const job = await this.findOne(id);
    if (job.status === status) return job;
    if (status === 'DRAFT' && job.applicant_count > 0) {
      throw new ConflictException('A job with applicants cannot go back to draft; close it instead');
    }
    const patch: Partial<JobsRow> = { status };
    if (status === 'OPEN' && !job.published_at) patch.published_at = new Date().toISOString();
    unwrap(await this.db.from('jobs').update(patch).eq('id', id).select('id').single(), NOT_FOUND);
    const verb = status === 'OPEN' ? 'published to the Job Board' : status === 'CLOSED' ? 'closed' : 'moved to draft';
    await this.activity.log(`job.${status.toLowerCase()}`, `Job "${job.title}" was ${verb}`, {
      actor,
      entityId: id,
    });
    return this.findOne(id);
  }

  async remove(id: string, actor: string): Promise<void> {
    const job = await this.findOne(id);
    if (job.applicant_count > 0) {
      throw new ConflictException('This job has applicants; close it instead of deleting it');
    }
    const res = await this.db.from('jobs').delete().eq('id', id).select('id');
    if (res.error) throw toHttpException(res.error);
    await this.activity.log('job.deleted', `Job "${job.title}" was deleted`, { actor });
  }

  // ================= public (served to the Job Board via the integration API) =================

  async listOpen(query: PublicJobQueryDto): Promise<Paginated<PublicJob>> {
    const range = pageRange(query);
    let q = this.db
      .from('jobs')
      .select(PUBLIC_COLUMNS, { count: 'exact' })
      .eq('status', 'OPEN')
      .or(`closes_at.is.null,closes_at.gte.${todayIso()}`)
      .order('published_at', { ascending: false })
      .range(range.from, range.to);
    if (query.department) q = q.eq('department', query.department);
    if (query.work_setup) q = q.eq('work_setup', query.work_setup);
    if (query.employment_type) q = q.eq('employment_type', query.employment_type);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(`title.ilike.%${search}%,department.ilike.%${search}%,location.ilike.%${search}%`);
    }
    return toPaginated(await q, range) as Paginated<PublicJob>;
  }

  /** 404 unless the job is open (drafts and closed jobs are invisible to applicants). */
  async getOpen(id: string): Promise<PublicJobDetail> {
    const res = await this.db
      .from('jobs')
      .select(`${PUBLIC_COLUMNS}, description, responsibilities, requirements, screening_questions`)
      .eq('id', id)
      .eq('status', 'OPEN')
      .maybeSingle();
    if (res.error) throw toHttpException(res.error, NOT_FOUND);
    if (!res.data) throw new NotFoundException('This job is not open for applications');
    const job = res.data as unknown as PublicJobDetail;
    if (job.closes_at && job.closes_at < todayIso()) {
      throw new NotFoundException('This job is no longer accepting applications');
    }
    return job;
  }

  /** Full open-job row, for validating an incoming application. */
  async getOpenRow(id: string): Promise<JobsRow> {
    await this.getOpen(id);
    return unwrap(await this.db.from('jobs').select('*').eq('id', id).single(), NOT_FOUND);
  }

  async companyProfile(): Promise<CompanyProfile> {
    const [settings, jobs] = await Promise.all([
      this.settings.company(),
      this.db
        .from('jobs')
        .select('department, openings')
        .eq('status', 'OPEN')
        .or(`closes_at.is.null,closes_at.gte.${todayIso()}`),
    ]);
    if (jobs.error) throw toHttpException(jobs.error);
    const byDept = new Map<string, number>();
    for (const j of jobs.data) byDept.set(j.department, (byDept.get(j.department) ?? 0) + 1);
    return {
      company_name: settings.company_name,
      tagline: settings.tagline,
      about: settings.about,
      open_roles: jobs.data.length,
      total_openings: jobs.data.reduce((sum, j) => sum + j.openings, 0),
      departments: [...byDept.entries()]
        .map(([name, open_roles]) => ({ name, open_roles }))
        .sort((a, b) => b.open_roles - a.open_roles || a.name.localeCompare(b.name)),
    };
  }

  // ================= helpers =================

  private async withCounts(rows: JobsRow[]): Promise<Job[]> {
    if (rows.length === 0) return [];
    const res = await this.db
      .from('applications')
      .select('job_id, status')
      .in(
        'job_id',
        rows.map((r) => r.id),
      );
    if (res.error) throw toHttpException(res.error);
    return rows.map((row) => {
      const apps = res.data.filter((a) => a.job_id === row.id);
      return {
        ...row,
        applicant_count: apps.length,
        active_count: apps.filter((a) => !isFinal(a.status)).length,
      };
    });
  }
}

function clean<T extends { requirements?: string[]; responsibilities?: string[] }>(body: T): T {
  const tidy = (list?: string[]) => list?.map((s) => s.trim()).filter(Boolean);
  return {
    ...body,
    ...(body.requirements && { requirements: tidy(body.requirements) }),
    ...(body.responsibilities && { responsibilities: tidy(body.responsibilities) }),
  };
}

function assertSalaryRange(min?: number | null, max?: number | null) {
  if (min != null && max != null && max < min) {
    throw new BadRequestException('salary_max must be greater than or equal to salary_min');
  }
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}
