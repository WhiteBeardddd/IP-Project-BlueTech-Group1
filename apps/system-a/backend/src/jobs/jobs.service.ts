import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  JobDetail,
  JobListing,
  JobPosting,
  JobStatus,
  JobsRow,
  JobsUpdate,
  Paginated,
  ScreeningQuestion,
} from '@bluetech/shared';
import { assertDeleted } from '../common/delete.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type {
  CreateJobBody,
  JobQueryDto,
  ModerateJobBody,
  PublicJobQueryDto,
  ScreeningQuestionBody,
  UpdateJobBody,
} from './jobs.dto.js';

const NOT_FOUND = 'Job not found';
const POSTING_COLUMNS =
  'id, recruiter_id, title, department, location, work_setup, employment_type, description, ' +
  'requirements, salary_min, salary_max, screening_questions, status, moderation_note, ' +
  'created_at, published_at, closes_at';
const LISTING_COLUMNS =
  'id, title, department, location, work_setup, employment_type, salary_min, salary_max, ' +
  'published_at, closes_at, recruiter:accounts(company_name)';
/** Recruiters may only edit postings that aren't live or under review. */
const EDITABLE: JobStatus[] = ['DRAFT', 'REJECTED'];

/** Which moderation decisions are valid from which status. */
const MODERATION_FROM: Record<ModerateJobBody['status'], JobStatus[]> = {
  PUBLISHED: ['PENDING_APPROVAL'],
  REJECTED: ['PENDING_APPROVAL', 'PUBLISHED'], // reject a submission, or take a live post down
  CLOSED: ['PUBLISHED'],
};

const today = () => new Date().toISOString().slice(0, 10);

type ListingRow = Omit<JobListing, 'company_name'> & {
  recruiter: { company_name: string | null } | null;
};

@Injectable()
export class JobsService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  // ---------- public ----------

  async listPublished(query: PublicJobQueryDto): Promise<Paginated<JobListing>> {
    const range = pageRange(query);
    let q = this.db
      .from('jobs')
      .select(LISTING_COLUMNS, { count: 'exact' })
      .eq('status', 'PUBLISHED')
      .or(`closes_at.is.null,closes_at.gte.${today()}`)
      .order(query.sort === 'title' ? 'title' : 'published_at', {
        ascending: query.sort === 'title',
      })
      .range(range.from, range.to);
    q = this.applyFilters(q, query);
    const page = toPaginated(await q, range) as unknown as Paginated<ListingRow>;
    return { ...page, data: page.data.map(toListing) };
  }

  /** 404 unless the job is published and still open. */
  async getPublished(id: string): Promise<JobDetail> {
    const res = await this.db
      .from('jobs')
      .select(`${LISTING_COLUMNS}, description, requirements, screening_questions, status`)
      .eq('id', id)
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    const row = res.data as unknown as
      | (ListingRow & Pick<JobDetail, 'description' | 'requirements' | 'screening_questions'> & {
          status: JobStatus;
        })
      | null;
    if (!row || row.status !== 'PUBLISHED' || (row.closes_at && row.closes_at < today())) {
      throw new NotFoundException(NOT_FOUND);
    }
    const { status: _status, description, requirements, screening_questions } = row;
    return { ...toListing(row), description, requirements, screening_questions };
  }

  /** The job as an applicant is about to apply to it; throws unless open. */
  async getOpenForApplication(id: string): Promise<JobsRow> {
    const job = unwrap(await this.db.from('jobs').select('*').eq('id', id).maybeSingle(), NOT_FOUND);
    if (job.status !== 'PUBLISHED' || (job.closes_at && job.closes_at < today())) {
      throw new NotFoundException('This job is no longer accepting applications');
    }
    return job;
  }

  // ---------- recruiter ----------

  async listOwn(recruiterId: string, query: JobQueryDto): Promise<Paginated<JobPosting>> {
    const range = pageRange(query);
    let q = this.db
      .from('jobs')
      .select(POSTING_COLUMNS, { count: 'exact' })
      .eq('recruiter_id', recruiterId)
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    q = this.applyFilters(q, query);
    if (query.status) q = q.eq('status', query.status);
    return toPaginated(await q, range) as unknown as Paginated<JobPosting>;
  }

  /** 404 (not 403) for other recruiters' jobs, so ids aren't confirmed to exist. */
  async getOwn(recruiterId: string, id: string): Promise<JobPosting> {
    const job = unwrap(
      await this.db
        .from('jobs')
        .select(POSTING_COLUMNS)
        .eq('id', id)
        .eq('recruiter_id', recruiterId)
        .maybeSingle(),
      NOT_FOUND,
    );
    return job as unknown as JobPosting;
  }

  async create(recruiterId: string, body: CreateJobBody): Promise<JobPosting> {
    assertSalaryRange(body.salary_min, body.salary_max);
    const row = unwrap(
      await this.db
        .from('jobs')
        .insert({
          ...body,
          recruiter_id: recruiterId,
          screening_questions: normalizeQuestions(body.screening_questions),
          status: 'DRAFT',
        })
        .select(POSTING_COLUMNS)
        .single(),
    );
    return row as unknown as JobPosting;
  }

  /** Only DRAFT or REJECTED postings; editing a rejected one returns it to DRAFT. */
  async update(recruiterId: string, id: string, body: UpdateJobBody): Promise<JobPosting> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const job = await this.getOwn(recruiterId, id);
    if (!EDITABLE.includes(job.status)) {
      throw new ConflictException(
        `A ${job.status} job can't be edited. Close it and post a new one instead.`,
      );
    }
    assertSalaryRange(body.salary_min ?? job.salary_min, body.salary_max ?? job.salary_max);

    const patch: JobsUpdate = { ...body, status: 'DRAFT', moderation_note: null };
    if (body.screening_questions) {
      patch.screening_questions = normalizeQuestions(body.screening_questions);
    }
    return this.guardedUpdate(id, job.status, patch);
  }

  async remove(recruiterId: string, id: string): Promise<void> {
    const job = await this.getOwn(recruiterId, id);
    if (job.status !== 'DRAFT') {
      throw new ConflictException('Only drafts can be deleted; close the job instead');
    }
    assertDeleted(
      await this.db.from('jobs').delete().eq('id', id).eq('status', 'DRAFT').select('id'),
      NOT_FOUND,
    );
  }

  async submitForApproval(recruiterId: string, id: string): Promise<JobPosting> {
    const job = await this.getOwn(recruiterId, id);
    if (!EDITABLE.includes(job.status)) {
      throw new ConflictException(`A ${job.status} job can't be submitted for approval`);
    }
    return this.guardedUpdate(id, job.status, { status: 'PENDING_APPROVAL' });
  }

  async close(recruiterId: string, id: string): Promise<JobPosting> {
    const job = await this.getOwn(recruiterId, id);
    if (job.status !== 'PUBLISHED') throw new ConflictException('Only published jobs can be closed');
    return this.guardedUpdate(id, 'PUBLISHED', { status: 'CLOSED' });
  }

  // ---------- admin ----------

  async listAll(query: JobQueryDto): Promise<Paginated<JobPosting>> {
    const range = pageRange(query);
    let q = this.db
      .from('jobs')
      .select(POSTING_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    q = this.applyFilters(q, query);
    if (query.status) q = q.eq('status', query.status);
    return toPaginated(await q, range) as unknown as Paginated<JobPosting>;
  }

  async moderate(id: string, body: ModerateJobBody): Promise<JobPosting> {
    const job = unwrap(
      await this.db.from('jobs').select('id, status').eq('id', id).maybeSingle(),
      NOT_FOUND,
    );
    if (!MODERATION_FROM[body.status].includes(job.status)) {
      throw new ConflictException(`Can't set a ${job.status} job to ${body.status}`);
    }
    if (body.status === 'REJECTED' && !body.moderation_note?.trim()) {
      throw new BadRequestException('moderation_note is required when rejecting a job');
    }
    const patch: JobsUpdate = { status: body.status, moderation_note: body.moderation_note ?? null };
    if (body.status === 'PUBLISHED') patch.published_at = new Date().toISOString();
    return this.guardedUpdate(id, job.status, patch);
  }

  // ---------- helpers ----------

  /** Updates only if the status hasn't changed underneath us. */
  private async guardedUpdate(id: string, expected: JobStatus, patch: JobsUpdate) {
    const res = await this.db
      .from('jobs')
      .update(patch)
      .eq('id', id)
      .eq('status', expected)
      .select(POSTING_COLUMNS)
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    if (!res.data) throw new ConflictException('The job was changed by someone else; reload and retry');
    return res.data as unknown as JobPosting;
  }

  private applyFilters<Q extends FilterableQuery<Q>>(q: Q, query: PublicJobQueryDto): Q {
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(`title.ilike.%${search}%,department.ilike.%${search}%,location.ilike.%${search}%`);
    }
    const location = query.location ? sanitizeSearch(query.location) : '';
    if (location) q = q.ilike('location', `%${location}%`);
    if (query.department) q = q.eq('department', query.department);
    if (query.employment_type) q = q.eq('employment_type', query.employment_type);
    if (query.work_setup) q = q.eq('work_setup', query.work_setup);
    return q;
  }
}

/** The slice of Supabase's query builder that applyFilters uses. */
interface FilterableQuery<Q> {
  or(filters: string): Q;
  ilike(column: 'location', pattern: string): Q;
  eq(column: 'department' | 'employment_type' | 'work_setup', value: string): Q;
}

function toListing(row: ListingRow): JobListing {
  const { recruiter, ...listing } = row;
  return { ...listing, company_name: recruiter?.company_name ?? '' };
}

function assertSalaryRange(min?: number | null, max?: number | null) {
  if (min != null && max != null && max < min) {
    throw new BadRequestException('salary_max must be greater than or equal to salary_min');
  }
}

/** Assigns ids to new questions and rejects duplicates. */
export function normalizeQuestions(questions: ScreeningQuestionBody[] = []): ScreeningQuestion[] {
  const seen = new Set<string>();
  return questions.map((q) => {
    const id = q.id || randomUUID().slice(0, 8);
    if (seen.has(id)) throw new BadRequestException(`Duplicate screening question id "${id}"`);
    seen.add(id);
    return { id, prompt: q.prompt.trim(), required: q.required };
  });
}
