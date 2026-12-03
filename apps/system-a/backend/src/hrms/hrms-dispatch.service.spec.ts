import { ConfigService } from '@nestjs/config';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INTEGRATION_API_KEY_HEADER, RECOMMEND_RETRY } from '@bluetech/shared';
import { fakeSupabase, ok, type FakeCall } from '../../test/fake-supabase.js';
import { ResumeStorageService } from '../supabase/resume-storage.service.js';
import { backoffMs, HrmsDispatchService } from './hrms-dispatch.service.js';

/** A minimal System B: records requests and answers with whatever the test sets. */
let server: Server;
let baseUrl: string;
let reply: { status: number; body: unknown };
let received: { headers: IncomingMessage['headers']; body: any }[];

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      received.push({ headers: req.headers, body: JSON.parse(raw || '{}') });
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  received = [];
  reply = { status: 202, body: { candidate_id: 'cand-1', status: 'Pending Review', duplicate: false } };
});

const claimedRow = (overrides: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  reference_code: 'BT-7K3Q9X',
  full_name: 'Juan Dela Cruz',
  email: 'juan@example.com',
  contact_number: '09171234567',
  resume_path: 'job-1/resume.pdf',
  status: 'RECOMMENDED_FOR_HIRE',
  offer_status: 'ACCEPTED',
  offer_basic_salary: 40000,
  offer_allowance: 2500,
  offer_start_date: '2026-12-01',
  hrms_sync_status: 'NOT_SENT',
  hrms_sync_attempts: 0,
  job: {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Frontend Developer',
    department: 'Engineering',
    recruiter: { full_name: 'Rita Recruiter', email: 'rita@acme.test' },
  },
  ...overrides,
});

function makeService(responses: Parameters<typeof fakeSupabase>[0], env: Record<string, string> = {}) {
  const fake = fakeSupabase(responses);
  const config = new ConfigService({
    HRMS_API_URL: baseUrl,
    HRMS_INTEGRATION_API_KEY: 'shared-secret',
    HRMS_SYNC_INTERVAL_MS: '0',
    ...env,
  });
  const service = new HrmsDispatchService(
    fake.supabase,
    new ResumeStorageService(fake.supabase),
    config,
  );
  return { service, ...fake };
}

/** The final `update applications` call that records the outcome. */
const resultPatch = (calls: FakeCall[]) => calls.at(-1)!.payload as Record<string, unknown>;

describe('HrmsDispatchService.dispatch', () => {
  it('posts the contract payload with the API key and records SENT', async () => {
    const { service, calls } = makeService([
      ok(claimedRow()),
      ok({ ...claimedRow(), hrms_sync_status: 'SENT', hrms_candidate_id: 'cand-1', hrms_sync_attempts: 1 }),
    ]);

    const sync = await service.dispatch('11111111-1111-4111-8111-111111111111');

    expect(received).toHaveLength(1);
    expect(received[0].headers[INTEGRATION_API_KEY_HEADER]).toBe('shared-secret');
    expect(received[0].body).toMatchObject({
      event: 'candidate.recommended_for_hire',
      version: 1,
      source: { system: 'job-board', reference_code: 'BT-7K3Q9X' },
      candidate: { email: 'juan@example.com', resume_url: expect.stringContaining('job-1/resume.pdf') },
      position: { title: 'Frontend Developer', department: 'Engineering' },
      offer: { basic_salary: 40000, allowance: 2500, start_date: '2026-12-01' },
      recruiter: { name: 'Rita Recruiter', email: 'rita@acme.test' },
    });
    expect(resultPatch(calls)).toMatchObject({
      hrms_sync_status: 'SENT',
      hrms_candidate_id: 'cand-1',
      hrms_next_attempt_at: null,
      hrms_sync_attempts: 1,
    });
    expect(sync?.status).toBe('SENT');
  });

  it('only claims rows that are due and not yet sent', async () => {
    const { service, calls } = makeService([ok(claimedRow()), ok(claimedRow())]);
    await service.dispatch('id');
    const claim = calls[0];
    expect(claim.op).toBe('update');
    expect(claim.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'status', 'RECOMMENDED_FOR_HIRE'],
        ['neq', 'hrms_sync_status', 'SENT'],
        ['lte', 'hrms_next_attempt_at', expect.any(String)],
      ]),
    );
  });

  it('does nothing when the row is not due (claimed elsewhere or already sent)', async () => {
    const { service, calls } = makeService([ok(null)]);
    expect(await service.dispatch('id')).toBeNull();
    expect(received).toHaveLength(0);
    expect(calls).toHaveLength(1);
  });

  it('schedules a retry with backoff when System B returns 5xx', async () => {
    reply = { status: 503, body: { message: 'down for maintenance' } };
    const { service, calls } = makeService([ok(claimedRow({ hrms_sync_attempts: 1 })), ok(claimedRow())]);
    const before = Date.now();

    await service.dispatch('id');

    const patch = resultPatch(calls);
    expect(patch.hrms_sync_status).toBe('FAILED');
    expect(patch.hrms_sync_attempts).toBe(2);
    expect(String(patch.hrms_last_error)).toContain('503');
    const next = Date.parse(patch.hrms_next_attempt_at as string);
    expect(next - before).toBeGreaterThanOrEqual(backoffMs(2) - 50);
  });

  it('schedules the retry after a slow failure finishes, not from when it started', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      await new Promise((r) => setTimeout(r, 300));
      return new Response('{}', { status: 502 });
    }) as typeof fetch;
    try {
      const { service, calls } = makeService([ok(claimedRow()), ok(claimedRow())]);
      await service.dispatch('id');
      const next = Date.parse(resultPatch(calls).hrms_next_attempt_at as string);
      expect(next - Date.now()).toBeGreaterThan(backoffMs(1) - 200);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stops retrying on a 4xx that needs a fix (e.g. wrong API key)', async () => {
    reply = { status: 401, body: { message: 'Invalid integration API key' } };
    const { service, calls } = makeService([ok(claimedRow()), ok(claimedRow())]);
    await service.dispatch('id');
    expect(resultPatch(calls)).toMatchObject({ hrms_sync_status: 'FAILED', hrms_next_attempt_at: null });
  });

  it('gives up after the last allowed attempt', async () => {
    reply = { status: 500, body: {} };
    const { service, calls } = makeService([
      ok(claimedRow({ hrms_sync_attempts: RECOMMEND_RETRY.maxAttempts - 1 })),
      ok(claimedRow()),
    ]);
    await service.dispatch('id');
    expect(resultPatch(calls)).toMatchObject({
      hrms_sync_attempts: RECOMMEND_RETRY.maxAttempts,
      hrms_next_attempt_at: null,
    });
  });

  it('treats an unreachable System B as retryable', async () => {
    const { service, calls } = makeService([ok(claimedRow()), ok(claimedRow())], {
      HRMS_API_URL: 'http://127.0.0.1:1',
    });
    await service.dispatch('id');
    const patch = resultPatch(calls);
    expect(String(patch.hrms_last_error)).toContain('HRMS unreachable');
    expect(patch.hrms_next_attempt_at).not.toBeNull();
  });

  it('refuses to send without an accepted offer', async () => {
    const { service, calls } = makeService([ok(claimedRow({ offer_status: 'PENDING' })), ok(claimedRow())]);
    await service.dispatch('id');
    expect(received).toHaveLength(0);
    expect(resultPatch(calls)).toMatchObject({ hrms_sync_status: 'FAILED', hrms_next_attempt_at: null });
  });
});

describe('HrmsDispatchService.sweep', () => {
  it('dispatches every due application', async () => {
    const { service, remaining } = makeService([
      ok([{ id: 'a' }, { id: 'b' }]),
      ok(claimedRow({ id: 'a' })),
      ok(claimedRow({ id: 'a' })),
      ok(null), // b was claimed by someone else
    ]);
    expect(await service.sweep()).toBe(2);
    expect(received).toHaveLength(1);
    expect(remaining()).toBe(0);
  });
});

describe('backoffMs', () => {
  it('doubles from the base delay', () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([2000, 4000, 8000, 16000]);
  });
});
