import { ConflictException, NotFoundException } from '@nestjs/common';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { CandidatesService } from './candidates.service.js';
import type { RecommendCandidateBody } from './candidates.dto.js';

type Response = { data: unknown; error: { code: string; message: string } | null };
type Call = { table: string; op: string; payload?: unknown; filters: [string, unknown][] };

/**
 * Minimal stand-in for the Supabase query builder. Each awaited query consumes
 * the next scripted response, and every call is recorded for assertions.
 */
function fakeSupabase(responses: Response[]) {
  const calls: Call[] = [];
  const queue = [...responses];
  const db = {
    from(table: string) {
      const call: Call = { table, op: 'select', filters: [] };
      calls.push(call);
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const m of ['select', 'single', 'maybeSingle', 'order', 'range', 'limit']) builder[m] = chain;
      for (const op of ['insert', 'update', 'upsert', 'delete']) {
        builder[op] = (payload?: unknown) => {
          call.op = op;
          call.payload = payload;
          return builder;
        };
      }
      builder.eq = (col: string, val: unknown) => {
        call.filters.push([col, val]);
        return builder;
      };
      builder.then = (resolve: (r: Response) => unknown) => {
        const next = queue.shift();
        if (!next) throw new Error(`Unscripted query on ${table}`);
        return Promise.resolve(next).then(resolve);
      };
      return builder;
    },
  };
  return { service: new CandidatesService({ db } as unknown as SupabaseService), calls };
}

const ok = (data: unknown): Response => ({ data, error: null });

const pendingCandidate = {
  id: 'cand-1',
  full_name: 'Juan Dela Cruz',
  email: 'juan@example.com',
  contact_number: '09171234567',
  position: 'Frontend Developer',
  department: 'Engineering',
  offered_basic_salary: 40000,
  offered_allowance: 2000,
  proposed_start_date: '2026-12-01',
  status: 'Pending Review',
};
const employee = { id: 'emp-uuid', employee_id: 'EMP-0007' };
const salary = { id: 'sal-1', employee_id: 'emp-uuid', basic_salary: 40000 };

describe('CandidatesService.approve', () => {
  it('creates the employee and salary from the offer, then marks the candidate Approved', async () => {
    const { service, calls } = fakeSupabase([
      ok(pendingCandidate),
      ok(employee),
      ok(salary),
      ok({ ...pendingCandidate, status: 'Approved', employee_id: employee.id }),
    ]);

    const result = await service.approve('cand-1', { basic_salary: 45000 });

    expect(result.employee).toEqual(employee);
    expect(result.candidate.status).toBe('Approved');
    expect(calls[1]).toMatchObject({
      table: 'employees',
      op: 'insert',
      payload: {
        email: 'juan@example.com',
        date_hired: '2026-12-01',
        employment_status: 'Probationary',
      },
    });
    expect(calls[2]).toMatchObject({
      table: 'salaries',
      op: 'insert',
      payload: { employee_id: 'emp-uuid', basic_salary: 45000, allowance: 2000, deductions: 0 },
    });
    // The status update is guarded so a concurrent review can't double-approve.
    expect(calls[3].filters).toContainEqual(['status', 'Pending Review']);
  });

  it('rejects candidates that were already reviewed', async () => {
    const { service } = fakeSupabase([ok({ ...pendingCandidate, status: 'Rejected' })]);
    await expect(service.approve('cand-1', {})).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes the new employee if the salary insert fails', async () => {
    const { service, calls } = fakeSupabase([
      ok(pendingCandidate),
      ok(employee),
      { data: null, error: { code: '23514', message: 'check violation' } },
      ok(null), // rollback delete
    ]);

    await expect(service.approve('cand-1', {})).rejects.toThrow('check violation');
    expect(calls.at(-1)).toMatchObject({
      table: 'employees',
      op: 'delete',
      filters: [['id', 'emp-uuid']],
    });
  });

  it('rolls back when another manager approved first', async () => {
    const { service, calls } = fakeSupabase([
      ok(pendingCandidate),
      ok(employee),
      ok(salary),
      ok(null), // guarded update matched no rows
      ok(null), // rollback delete
    ]);

    await expect(service.approve('cand-1', {})).rejects.toBeInstanceOf(ConflictException);
    expect(calls.at(-1)).toMatchObject({ table: 'employees', op: 'delete' });
  });
});

describe('CandidatesService.recommend', () => {
  const payload = {
    source: { application_id: 'app-1', reference_code: 'APP-2026-0001' },
    candidate: { full_name: 'Juan', email: 'Juan@Example.com', contact_number: null, resume_url: null },
    position: { title: 'Dev', department: 'Engineering' },
    offer: { basic_salary: 40000, allowance: 0, start_date: null },
    recruiter: { name: 'R', email: 'r@example.com' },
  } as unknown as RecommendCandidateBody;

  it('inserts a Pending Review candidate', async () => {
    const { service, calls } = fakeSupabase([
      ok(null),
      ok({ id: 'cand-9', status: 'Pending Review' }),
    ]);
    await expect(service.recommend(payload)).resolves.toEqual({
      candidate_id: 'cand-9',
      status: 'Pending Review',
      duplicate: false,
    });
    expect(calls[1].payload).toMatchObject({ email: 'juan@example.com', status: 'Pending Review' });
  });

  it('is idempotent on the source application id', async () => {
    const { service, calls } = fakeSupabase([ok({ id: 'cand-9', status: 'Approved' })]);
    await expect(service.recommend(payload)).resolves.toEqual({
      candidate_id: 'cand-9',
      status: 'Approved',
      duplicate: true,
    });
    expect(calls).toHaveLength(1);
  });

  it('treats a unique-index race as a duplicate', async () => {
    const { service } = fakeSupabase([
      ok(null),
      { data: null, error: { code: '23505', message: 'duplicate key' } },
      ok({ id: 'cand-9', status: 'Pending Review' }),
    ]);
    await expect(service.recommend(payload)).resolves.toMatchObject({ duplicate: true });
  });
});

describe('CandidatesService.statusByReference', () => {
  it('returns the HR decision for a reference code', async () => {
    const { service, calls } = fakeSupabase([
      ok({
        id: 'cand-9',
        source_reference_code: 'APP-2026-0001',
        status: 'Approved',
        reviewed_at: '2026-12-07T10:00:00Z',
        employee_id: 'emp-uuid',
      }),
    ]);
    await expect(service.statusByReference('APP-2026-0001')).resolves.toEqual({
      candidate_id: 'cand-9',
      reference_code: 'APP-2026-0001',
      status: 'Approved',
      reviewed_at: '2026-12-07T10:00:00Z',
      employee_id: 'emp-uuid',
    });
    expect(calls[0]).toMatchObject({
      table: 'candidates',
      filters: [['source_reference_code', 'APP-2026-0001']],
    });
  });

  it('returns 404 for an unknown reference code', async () => {
    const { service } = fakeSupabase([
      { data: null, error: { code: 'PGRST116', message: 'no rows' } },
    ]);
    await expect(service.statusByReference('APP-NOPE')).rejects.toBeInstanceOf(NotFoundException);
  });
});
