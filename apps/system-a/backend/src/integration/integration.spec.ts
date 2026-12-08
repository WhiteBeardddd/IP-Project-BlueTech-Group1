import { createHmac } from 'node:crypto';
import { BadGatewayException, HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApplicantApplicationView } from '@bluetech/shared';
import { mirrorPatch, firstName } from '../applicant/applicant.service.js';
import { describeChange, verifySignature } from '../webhooks/webhooks.service.js';
import { HrmsClient, HrmsUnavailableException } from './hrms-client.service.js';
import type { IntegrationLogService } from './integration-log.service.js';

const SECRET = 'shared-integration-key';
const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('verifySignature', () => {
  const body = JSON.stringify({ event_id: 'e1', event_type: 'application.updated' });

  it('accepts a signature made with the shared key', () => {
    expect(verifySignature(Buffer.from(body), sign(body), SECRET)).toBe(true);
  });

  it('rejects a different key, a tampered body or a missing header', () => {
    expect(verifySignature(Buffer.from(body), sign(body, 'other-key'), SECRET)).toBe(false);
    expect(verifySignature(Buffer.from(body + ' '), sign(body), SECRET)).toBe(false);
    expect(verifySignature(Buffer.from(body), undefined, SECRET)).toBe(false);
    expect(verifySignature(Buffer.from(body), 'md5=abc', SECRET)).toBe(false);
  });
});

function view(overrides: Partial<ApplicantApplicationView> = {}): ApplicantApplicationView {
  return {
    id: 'a1',
    reference_code: 'BT-0001',
    status: 'SCREENING',
    submitted_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    next_step_at: null,
    next_step_location: null,
    job: { id: 'j1', title: 'Payroll Specialist', department: 'Finance', location: 'Makati' },
    offer: null,
    timeline: [],
    ...overrides,
  } as ApplicantApplicationView;
}

describe('describeChange', () => {
  it('uses the applicant-facing copy and appends the HR note', () => {
    const { title, body } = describeChange('SCREENING', view(), 'We liked your CV.');
    expect(title).toContain('Payroll Specialist');
    expect(body).toContain('Note from the team: We liked your CV.');
  });

  it('includes the schedule for interview stages', () => {
    const { body } = describeChange(
      'INITIAL_INTERVIEW',
      view({ status: 'INITIAL_INTERVIEW', next_step_at: '2026-12-10T02:00:00Z', next_step_location: 'Makati office' }),
      null,
    );
    expect(body).toContain('Scheduled for');
    expect(body).toContain('Makati office');
  });
});

describe('mirror helpers', () => {
  it('copies the live status into the mirror row', () => {
    const patch = mirrorPatch(view({ status: 'FINAL_INTERVIEW' }));
    expect(patch).toMatchObject({ status: 'FINAL_INTERVIEW', job_title: 'Payroll Specialist', department: 'Finance' });
    expect(patch.last_synced_at).toBeTruthy();
  });

  it('takes the first name', () => {
    expect(firstName('  Juan  dela Cruz ')).toBe('Juan');
  });
});

describe('HrmsClient error mapping', () => {
  const config = { get: (k: string) => ({ HRMS_API_URL: 'http://hrms.test', HRMS_INTEGRATION_API_KEY: SECRET })[k] } as unknown as ConfigService;
  const log = { record: vi.fn() } as unknown as IntegrationLogService;
  const client = new HrmsClient(config, log);
  const respond = (status: number, body: unknown) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));

  afterEach(() => vi.restoreAllMocks());

  it('sends the integration key and returns the parsed body', async () => {
    const spy = respond(200, { ok: true });
    await expect(client.get('/integration/v1/jobs')).resolves.toEqual({ ok: true });
    const headers = spy.mock.calls[0][1]!.headers as Record<string, string>;
    expect(headers['x-bluetech-api-key']).toBe(SECRET);
  });

  it('passes client errors through with the HRMS message', async () => {
    respond(409, { message: 'You already applied to this job' });
    const err = await client.post('/x', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(409);
    expect((err as HttpException).message).toBe('You already applied to this job');
  });

  it('hides credential failures and server errors behind 502', async () => {
    respond(401, { message: 'bad key' });
    await expect(client.get('/x')).rejects.toBeInstanceOf(BadGatewayException);
    respond(500, {});
    await expect(client.get('/x')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('reports 503 when the HRMS cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    await expect(client.get('/x')).rejects.toBeInstanceOf(HrmsUnavailableException);
  });
});
