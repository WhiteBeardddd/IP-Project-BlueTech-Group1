import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { fakeSupabase, ok, pgError } from '../../test/fake-supabase.js';
import type { HrmsDispatchService } from '../hrms/hrms-dispatch.service.js';
import type { JobsService } from '../jobs/jobs.service.js';
import { ResumeStorageService } from '../supabase/resume-storage.service.js';
import { SubmitApplicationBody } from './applications.dto.js';
import {
  ApplicationsService,
  explainBlockedMove,
  hashToken,
  referenceCode,
  validateAnswers,
} from './applications.service.js';
import { validateResume } from './resume-file.js';

const questions = [
  { id: 'q1', prompt: 'Years of React experience?', required: true },
  { id: 'q2', prompt: 'Portfolio link', required: false },
];
const pdf = (size = 1000) => ({
  buffer: Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(size)]),
  mimetype: 'application/pdf',
  size: size + 8,
  originalname: 'cv.pdf',
});
const TOKEN = 'a'.repeat(43);

const appRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'app-1',
  job_id: 'job-1',
  reference_code: 'BT-ABC234',
  full_name: 'Juan',
  email: 'juan@example.com',
  contact_number: null,
  resume_path: 'job-1/x.pdf',
  answers: [],
  status: 'OFFER',
  offer_basic_salary: 40000,
  offer_allowance: 0,
  offer_start_date: null,
  offer_status: 'PENDING',
  offer_extended_at: '2026-11-01T00:00:00Z',
  offer_responded_at: null,
  hrms_sync_status: 'NOT_SENT',
  hrms_candidate_id: null,
  hrms_sync_attempts: 0,
  hrms_last_error: null,
  hrms_last_attempt_at: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  job: { title: 'Frontend Developer', recruiter: { company_name: 'Acme' } },
  ...overrides,
});

function makeService(responses: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(responses);
  const resumes = new ResumeStorageService(fake.supabase);
  const hrms = { dispatch: vi.fn().mockResolvedValue(null), resend: vi.fn() };
  const jobs = {
    getOpenForApplication: vi.fn().mockResolvedValue({ id: 'job-1', screening_questions: questions }),
  };
  const service = new ApplicationsService(
    fake.supabase,
    resumes,
    jobs as unknown as JobsService,
    hrms as unknown as HrmsDispatchService,
    new ConfigService({ PUBLIC_APP_URL: 'https://jobs.example' }),
  );
  return { service, hrms, resumes, ...fake };
}

describe('validateAnswers', () => {
  const answer = (question_id: string, text: string) => ({ question_id, answer: text });

  it('keeps answers in question order and drops blanks', () => {
    expect(validateAnswers(questions, [answer('q2', ' '), answer('q1', ' 3 years ')])).toEqual([
      { question_id: 'q1', answer: '3 years' },
    ]);
  });

  it('requires required questions', () => {
    expect(() => validateAnswers(questions, [answer('q1', '   ')])).toThrow(
      /Years of React experience/,
    );
  });

  it('rejects unknown and duplicate questions', () => {
    expect(() => validateAnswers(questions, [answer('q1', 'x'), answer('zz', 'y')])).toThrow(/Unknown/);
    expect(() => validateAnswers(questions, [answer('q1', 'x'), answer('q1', 'y')])).toThrow(/twice/);
  });
});

describe('SubmitApplicationBody (multipart)', () => {
  it('parses answers from a JSON string', async () => {
    const body = plainToInstance(SubmitApplicationBody, {
      full_name: 'Juan',
      email: 'juan@example.com',
      answers: JSON.stringify([{ question_id: 'q1', answer: '3' }]),
    });
    expect(await validate(body)).toEqual([]);
    expect(body.answers[0].question_id).toBe('q1');
  });

  it('reports malformed JSON as a validation error', async () => {
    const body = plainToInstance(SubmitApplicationBody, {
      full_name: 'Juan',
      email: 'juan@example.com',
      answers: '{not json',
    });
    const errors = await validate(body);
    expect(errors.map((e) => e.property)).toContain('answers');
  });
});

describe('validateResume', () => {
  it('accepts a real PDF', () => {
    expect(validateResume(pdf())).toEqual({ ext: '.pdf', mime: 'application/pdf' });
  });

  it('rejects a file whose bytes do not match its declared type', () => {
    const exe = { ...pdf(), buffer: Buffer.from('MZ\x90\x00 this is an exe') };
    expect(() => validateResume(exe)).toThrow(/does not match/);
  });

  it('rejects missing files and other types', () => {
    expect(() => validateResume(undefined)).toThrow(BadRequestException);
    expect(() => validateResume({ ...pdf(), mimetype: 'image/png' })).toThrow(/PDF, DOC or DOCX/);
  });
});

describe('referenceCode / hashToken', () => {
  it('produces unambiguous codes', () => {
    for (let i = 0; i < 50; i++) expect(referenceCode()).toMatch(/^BT-[2-9A-HJKMNP-TV-Z]{6}$/);
  });
  it('hashes tokens deterministically', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).toHaveLength(64);
  });
});

describe('explainBlockedMove', () => {
  it('explains the accepted-offer rule', () => {
    expect(explainBlockedMove('OFFER', 'RECOMMENDED_FOR_HIRE', 'PENDING')).toMatch(/accept the offer/);
  });
  it('names the next stage when skipping ahead', () => {
    expect(explainBlockedMove('APPLIED', 'FINAL_INTERVIEW', null)).toMatch(/next stage is Screening/);
  });
});

describe('ApplicationsService.apply', () => {
  const body = { full_name: ' Juan ', email: 'Juan@Example.com', answers: [{ question_id: 'q1', answer: '3' }] };

  it('stores the application and returns the private status link', async () => {
    const { service, calls } = makeService([ok(null), ok({ reference_code: 'BT-X' })]);
    const res = await service.apply('job-1', body, pdf());

    expect(res.reference_code).toMatch(/^BT-/);
    expect(res.status_url).toMatch(/^https:\/\/jobs\.example\/applications\/status\/[A-Za-z0-9_-]{43}$/);
    const insert = calls[1];
    const token = res.status_url.split('/').pop()!;
    expect(insert.payload).toMatchObject({
      email: 'juan@example.com',
      full_name: 'Juan',
      status_token_hash: hashToken(token), // only the hash is stored
      answers: [{ question_id: 'q1', answer: '3' }],
    });
  });

  it('rejects a second application to the same job before uploading', async () => {
    const { service, resumes } = makeService([ok({ id: 'existing' })]);
    const upload = vi.spyOn(resumes, 'upload');
    await expect(service.apply('job-1', body, pdf())).rejects.toBeInstanceOf(ConflictException);
    expect(upload).not.toHaveBeenCalled();
  });

  it('deletes the uploaded resume if the insert fails', async () => {
    const { service, resumes } = makeService([
      ok(null),
      pgError('23505', 'duplicate key value violates unique constraint "applications_job_id_email_key"'),
    ]);
    const remove = vi.spyOn(resumes, 'remove');
    await expect(service.apply('job-1', body, pdf())).rejects.toBeInstanceOf(ConflictException);
    expect(remove).toHaveBeenCalledWith(expect.stringMatching(/^job-1\/.+\.pdf$/));
  });

  it('retries when a reference code collides', async () => {
    const { service } = makeService([
      ok(null),
      pgError('23505', 'duplicate key value violates unique constraint "applications_reference_code_key"'),
      ok({ reference_code: 'BT-Y' }),
    ]);
    await expect(service.apply('job-1', body, pdf())).resolves.toHaveProperty('status_url');
  });
});

describe('ApplicationsService.respondToOffer', () => {
  it('accepting moves to RECOMMENDED_FOR_HIRE and starts the HRMS hand-off', async () => {
    const accepted = appRow({ status: 'RECOMMENDED_FOR_HIRE', offer_status: 'ACCEPTED' });
    const { service, calls, hrms } = makeService([ok(appRow()), ok([accepted]), ok(accepted)]);

    const view = await service.respondToOffer(TOKEN, true);

    expect(calls[1]).toMatchObject({
      op: 'rpc',
      table: 'transition_application',
      payload: { p_from: 'OFFER', p_to: 'RECOMMENDED_FOR_HIRE', p_offer_status: 'ACCEPTED' },
    });
    expect(hrms.dispatch).toHaveBeenCalledWith('app-1');
    expect(view).toMatchObject({ status: 'RECOMMENDED_FOR_HIRE', status_label: 'Recommended for Hire' });
  });

  it('declining withdraws the application without contacting HRMS', async () => {
    const declined = appRow({ status: 'WITHDRAWN', offer_status: 'DECLINED' });
    const { service, calls, hrms } = makeService([ok(appRow()), ok([declined]), ok(declined)]);
    await service.respondToOffer(TOKEN, false);
    expect(calls[1].payload).toMatchObject({ p_to: 'WITHDRAWN', p_offer_status: 'DECLINED' });
    expect(hrms.dispatch).not.toHaveBeenCalled();
  });

  it('409s when there is no pending offer', async () => {
    const { service } = makeService([ok(appRow({ status: 'FINAL_INTERVIEW', offer_status: null }))]);
    await expect(service.respondToOffer(TOKEN, true)).rejects.toBeInstanceOf(ConflictException);
  });

  it('409s when the offer was answered concurrently', async () => {
    const { service } = makeService([ok(appRow()), ok([])]);
    await expect(service.respondToOffer(TOKEN, true)).rejects.toBeInstanceOf(ConflictException);
  });

  it('404s on malformed tokens without querying', async () => {
    const { service, calls } = makeService([]);
    await expect(service.statusView('short')).rejects.toBeInstanceOf(NotFoundException);
    expect(calls).toHaveLength(0);
  });
});

describe('ApplicationsService.moveStage', () => {
  it('advances one stage and records who moved it', async () => {
    const moved = appRow({ status: 'SCREENING', offer_status: null });
    const { service, calls, hrms } = makeService([
      ok(appRow({ status: 'APPLIED', offer_status: null })),
      ok([moved]),
      ok(moved),
      ok([]),
    ]);
    const result = await service.moveStage('rec-1', 'app-1', { to: 'SCREENING', note: 'Looks good' });
    expect(calls[1].payload).toMatchObject({
      p_from: 'APPLIED',
      p_to: 'SCREENING',
      p_changed_by: 'rec-1',
      p_note: 'Looks good',
    });
    expect(result.status).toBe('SCREENING');
    expect(result.resume_url).toContain('storage.test');
    expect(hrms.dispatch).not.toHaveBeenCalled();
  });

  it('refuses to skip stages', async () => {
    const { service, calls } = makeService([ok(appRow({ status: 'APPLIED', offer_status: null }))]);
    await expect(service.moveStage('rec-1', 'app-1', { to: 'OFFER' })).rejects.toThrow(/next stage/);
    expect(calls.some((c) => c.op === 'rpc')).toBe(false);
  });

  it('only scopes to the recruiter’s own jobs', async () => {
    const { service, calls } = makeService([ok(null)]);
    await expect(service.moveStage('rec-2', 'app-1', { to: 'SCREENING' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(calls[0].filters).toContainEqual(['eq', 'job.recruiter_id', 'rec-2']);
  });
});
