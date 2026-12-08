import { BadRequestException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import {
  APPLICATION_STATUS_LABELS,
  canExtendOffer,
  canHire,
  canMoveTo,
  canWithdraw,
  type ApplicationsRow,
  type ApplicationEventsRow,
} from '@bluetech/shared';
import { toApplicantView } from '../outbox/applicant-view.js';
import { backoffMs, signBody } from '../outbox/webhook-dispatcher.service.js';
import {
  explainBlockedMove,
  parseAnswers,
  referenceCode,
  toStatusLookup,
  validateAnswers,
} from './applications.service.js';

describe('pipeline rules', () => {
  it('moves forward, may skip stages, never backwards', () => {
    expect(canMoveTo('APPLIED', 'SCREENING')).toBe(true);
    expect(canMoveTo('SCREENING', 'FINAL_INTERVIEW')).toBe(true);
    expect(canMoveTo('FINAL_INTERVIEW', 'INITIAL_INTERVIEW')).toBe(false);
    expect(canMoveTo('SCREENING', 'SCREENING')).toBe(false);
  });

  it('rejects from any open stage but not from a finished one', () => {
    expect(canMoveTo('TECHNICAL_EXAM', 'REJECTED')).toBe(true);
    expect(canMoveTo('HIRED', 'REJECTED')).toBe(false);
    expect(canMoveTo('WITHDRAWN', 'SCREENING')).toBe(false);
  });

  it('keeps OFFER, HIRED and WITHDRAWN behind their dedicated actions', () => {
    expect(canMoveTo('FINAL_INTERVIEW', 'OFFER')).toBe(false);
    expect(canMoveTo('OFFER', 'HIRED')).toBe(false);
    expect(canMoveTo('SCREENING', 'WITHDRAWN')).toBe(false);
    expect(explainBlockedMove('FINAL_INTERVIEW', 'OFFER')).toMatch(/Extend offer/);
  });

  it('allows offers from screening onwards and revisions only while pending', () => {
    expect(canExtendOffer('APPLIED', null)).toBe(false);
    expect(canExtendOffer('FINAL_INTERVIEW', null)).toBe(true);
    expect(canExtendOffer('OFFER', 'PENDING')).toBe(true);
    expect(canExtendOffer('OFFER', 'ACCEPTED')).toBe(false);
  });

  it('hires only an accepted offer', () => {
    expect(canHire('OFFER', 'ACCEPTED')).toBe(true);
    expect(canHire('OFFER', 'PENDING')).toBe(false);
    expect(canHire('FINAL_INTERVIEW', null)).toBe(false);
  });

  it('lets applicants withdraw unfinished applications only', () => {
    expect(canWithdraw('OFFER')).toBe(true);
    expect(canWithdraw('HIRED')).toBe(false);
  });
});

describe('application submission helpers', () => {
  const questions = [
    { id: 'years', prompt: 'Years of experience?', required: true },
    { id: 'portfolio', prompt: 'Portfolio link', required: false },
  ];

  it('generates BT- reference codes without ambiguous characters', () => {
    for (let i = 0; i < 50; i++) expect(referenceCode()).toMatch(/^BT-[2-9A-HJKMNP-TV-Z]{6}$/);
  });

  it('parses the multipart answers field', () => {
    expect(parseAnswers('[{"question_id":"years","answer":"3"}]')).toEqual([{ question_id: 'years', answer: '3' }]);
    expect(parseAnswers(undefined)).toEqual([]);
    expect(() => parseAnswers('{"nope":1}')).toThrow(BadRequestException);
  });

  it('requires required questions and orders answers by question', () => {
    expect(() => validateAnswers(questions, [])).toThrow(/Years of experience/);
    expect(
      validateAnswers(questions, [
        { question_id: 'portfolio', answer: ' https://x.dev ' },
        { question_id: 'years', answer: '5' },
      ]),
    ).toEqual([
      { question_id: 'years', answer: '5' },
      { question_id: 'portfolio', answer: 'https://x.dev' },
    ]);
  });

  it('rejects unknown and duplicate answers', () => {
    expect(() => validateAnswers(questions, [{ question_id: 'x', answer: '1' }])).toThrow(/Unknown/);
    expect(() =>
      validateAnswers(questions, [
        { question_id: 'years', answer: '1' },
        { question_id: 'years', answer: '2' },
      ]),
    ).toThrow(/twice/);
  });
});

describe('webhook delivery', () => {
  it('signs the exact body with HMAC-SHA256', () => {
    const body = '{"event_id":"1"}';
    const expected = createHmac('sha256', 'secret').update(body).digest('hex');
    expect(signBody(body, 'secret')).toBe(`sha256=${expected}`);
  });

  it('backs off exponentially with a cap', () => {
    expect(backoffMs(1)).toBe(5_000);
    expect(backoffMs(2)).toBe(10_000);
    expect(backoffMs(20)).toBe(15 * 60_000);
  });
});

describe('applicant view', () => {
  const row = {
    id: 'a1',
    job_id: 'j1',
    reference_code: 'BT-ABCDEF',
    applicant_ref: 'acc-1',
    full_name: 'Ana Cruz',
    email: 'ana@example.com',
    contact_number: null,
    resume_path: 'j1/x.pdf',
    cover_letter: null,
    answers: [],
    status: 'OFFER',
    rating: 5,
    next_step_at: null,
    next_step_location: null,
    offer_basic_salary: 30000,
    offer_allowance: 2000,
    offer_start_date: '2027-01-04',
    offer_status: 'PENDING',
    offer_extended_at: '2026-12-01T00:00:00Z',
    offer_responded_at: null,
    employee_id: null,
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  } satisfies ApplicationsRow;

  it('exposes the offer and applicant wording but never the HR rating', () => {
    const events: ApplicationEventsRow[] = [
      {
        id: 'e1',
        application_id: 'a1',
        from_status: null,
        to_status: 'APPLIED',
        note: null,
        visible_to_applicant: true,
        actor: 'APPLICANT',
        changed_by: null,
        created_at: '2026-11-20T00:00:00Z',
      },
    ];
    const view = toApplicantView(row, { id: 'j1', title: 'Analyst', department: 'Finance', location: 'Cebu' }, events);
    expect(view.status_label).toBe('Offer extended');
    expect(view.offer).toMatchObject({ basic_salary: 30000, allowance: 2000, status: 'PENDING' });
    expect(view.timeline).toEqual([{ status: 'APPLIED', label: 'Application received', note: null, at: events[0].created_at }]);
    expect(view).not.toHaveProperty('rating');
    expect(view).not.toHaveProperty('resume_path');
  });
});

describe('status lookup', () => {
  const row = {
    id: '6f1c2a40-0000-4000-8000-000000000001',
    reference_code: 'BT-7KQ2MX',
    status: 'OFFER' as const,
    offer_status: 'ACCEPTED' as const,
    employee_id: null,
    updated_at: '2026-12-08T09:00:00Z',
  };

  it('returns the stage with its label and no internal fields', () => {
    expect(toStatusLookup(row)).toEqual({
      application_id: row.id,
      reference_code: 'BT-7KQ2MX',
      status: 'OFFER',
      status_label: APPLICATION_STATUS_LABELS.OFFER,
      offer_status: 'ACCEPTED',
      employee_id: null,
      updated_at: '2026-12-08T09:00:00Z',
    });
  });

  it('carries the employee id once hired', () => {
    const hired = toStatusLookup({ ...row, status: 'HIRED', employee_id: 'emp-uuid' });
    expect(hired.status_label).toBe(APPLICATION_STATUS_LABELS.HIRED);
    expect(hired.employee_id).toBe('emp-uuid');
  });
});
