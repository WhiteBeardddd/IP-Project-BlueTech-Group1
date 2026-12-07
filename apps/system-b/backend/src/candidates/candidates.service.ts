import { ConflictException, Injectable, Logger } from '@nestjs/common';
import {
  DEFAULT_EMPLOYMENT_STATUS,
  type ApproveCandidateResponse,
  type CandidateStatusResponse,
  type Candidate,
  type Paginated,
  type RecommendCandidateResponse,
} from '@bluetech/shared';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type {
  ApproveCandidateBody,
  CandidateQueryDto,
  RecommendCandidateBody,
  RejectCandidateBody,
} from './candidates.dto.js';

const NOT_FOUND = 'Candidate not found';
const PENDING = 'Pending Review';

@Injectable()
export class CandidatesService {
  private readonly logger = new Logger(CandidatesService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  /**
   * Webhook from System A. Idempotent on `source.application_id`: a resend
   * returns the existing candidate with `duplicate: true`.
   */
  async recommend(body: RecommendCandidateBody): Promise<RecommendCandidateResponse> {
    const existing = await this.findBySourceApplication(body.source.application_id);
    if (existing) return { candidate_id: existing.id, status: existing.status, duplicate: true };

    const res = await this.db
      .from('candidates')
      .insert({
        source_application_id: body.source.application_id,
        source_reference_code: body.source.reference_code,
        full_name: body.candidate.full_name,
        email: body.candidate.email.toLowerCase(),
        contact_number: body.candidate.contact_number,
        resume_url: body.candidate.resume_url,
        position: body.position.title,
        department: body.position.department,
        offered_basic_salary: body.offer.basic_salary,
        offered_allowance: body.offer.allowance,
        proposed_start_date: body.offer.start_date,
        recruiter_name: body.recruiter.name,
        recruiter_email: body.recruiter.email,
        notes: body.notes ?? null,
        status: PENDING,
      })
      .select('id, status')
      .single();

    // Two concurrent deliveries of the same application: the loser hits the unique index.
    if (res.error?.code === '23505') {
      const winner = await this.findBySourceApplication(body.source.application_id);
      if (winner) return { candidate_id: winner.id, status: winner.status, duplicate: true };
    }
    const created = unwrap(res);
    this.logger.log(`Received candidate ${body.source.reference_code} -> ${created.id}`);
    return { candidate_id: created.id, status: created.status, duplicate: false };
  }

  async findAll(query: CandidateQueryDto): Promise<Paginated<Candidate>> {
    const range = pageRange(query);
    let q = this.db
      .from('candidates')
      .select('*', { count: 'exact' })
      .order('recommended_at', { ascending: false })
      .range(range.from, range.to);
    if (query.status) q = q.eq('status', query.status);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,source_reference_code.ilike.%${search}%`,
      );
    }
    return toPaginated(await q, range);
  }

  async statusByReference(referenceCode: string): Promise<CandidateStatusResponse> {
    const row = unwrap(
      await this.db
        .from('candidates')
        .select('id, source_reference_code, status, reviewed_at, employee_id')
        .eq('source_reference_code', referenceCode)
        .order('recommended_at', { ascending: false })
        .limit(1)
        .single(),
      NOT_FOUND,
    );
    return {
      candidate_id: row.id,
      reference_code: row.source_reference_code,
      status: row.status,
      reviewed_at: row.reviewed_at,
      employee_id: row.employee_id,
    };
  }

  async findOne(id: string): Promise<Candidate> {
    return unwrap(await this.db.from('candidates').select().eq('id', id).single(), NOT_FOUND);
  }

  /**
   * HR Manager approval: creates the employee (DB assigns EMP-xxxx), initialises
   * their salary from the offer, then marks the candidate Approved.
   *
   * PostgREST has no multi-statement transactions, so if a later step fails the
   * new employee is deleted again (cascading to the salary row).
   */
  async approve(
    id: string,
    body: ApproveCandidateBody,
    reviewerId: string | null = null,
  ): Promise<ApproveCandidateResponse> {
    const candidate = await this.findOne(id);
    this.assertPending(candidate);

    const employee = unwrap(
      await this.db
        .from('employees')
        .insert({
          full_name: candidate.full_name,
          email: candidate.email,
          contact_number: candidate.contact_number,
          position: body.position ?? candidate.position,
          department: body.department ?? candidate.department,
          date_hired: body.date_hired ?? candidate.proposed_start_date ?? undefined,
          employment_status: body.employment_status ?? DEFAULT_EMPLOYMENT_STATUS,
        })
        .select()
        .single(),
    );

    try {
      const salary = unwrap(
        await this.db
          .from('salaries')
          .insert({
            employee_id: employee.id,
            basic_salary: body.basic_salary ?? candidate.offered_basic_salary,
            allowance: body.allowance ?? candidate.offered_allowance,
            deductions: 0,
          })
          .select()
          .single(),
      );

      // Only flip rows that are still pending, so two managers can't both approve.
      const updated = await this.db
        .from('candidates')
        .update({
          status: 'Approved',
          employee_id: employee.id,
          reviewed_by: reviewerId,
          reviewed_at: new Date().toISOString(),
          review_notes: body.review_notes ?? null,
        })
        .eq('id', id)
        .eq('status', PENDING)
        .select()
        .maybeSingle();
      if (updated.error) throw toHttpException(updated.error);
      if (!updated.data) throw new ConflictException('Candidate was already reviewed');

      this.logger.log(`Approved candidate ${id} as ${employee.employee_id}`);
      return { candidate: updated.data, employee, salary };
    } catch (err) {
      const rollback = await this.db.from('employees').delete().eq('id', employee.id);
      if (rollback.error) {
        this.logger.error(
          `Rollback failed: employee ${employee.id} left behind for candidate ${id}`,
          rollback.error.message,
        );
      }
      throw err;
    }
  }

  async reject(
    id: string,
    body: RejectCandidateBody,
    reviewerId: string | null = null,
  ): Promise<Candidate> {
    this.assertPending(await this.findOne(id));
    const updated = await this.db
      .from('candidates')
      .update({
        status: 'Rejected',
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        review_notes: body.review_notes,
      })
      .eq('id', id)
      .eq('status', PENDING)
      .select()
      .maybeSingle();
    if (updated.error) throw toHttpException(updated.error);
    if (!updated.data) throw new ConflictException('Candidate was already reviewed');
    return updated.data;
  }

  private async findBySourceApplication(applicationId: string) {
    const res = await this.db
      .from('candidates')
      .select('id, status')
      .eq('source_application_id', applicationId)
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  private assertPending(candidate: Candidate): void {
    if (candidate.status !== PENDING) {
      throw new ConflictException(`Candidate is already ${candidate.status}`);
    }
  }
}
