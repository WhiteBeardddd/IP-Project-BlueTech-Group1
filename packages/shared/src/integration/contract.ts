/**
 * Internal API between the two silos.
 *
 *   Job Board ──REST (sync, API key)──────────────▶ HRMS   /integration/v1/*
 *   Job Board ◀──webhook (async, outbox + retry, HMAC)── HRMS
 *
 * The HRMS owns jobs and applications. The Job Board never reads the HRMS
 * schema: it calls these endpoints and keeps a mirror updated by webhooks.
 */

import type { ISODate, ISODateTime, UUID } from '../common.js';
import type {
  ApplicationStatus,
  EmploymentType,
  OfferStatus,
  ScreeningAnswer,
  ScreeningQuestion,
  WorkSetup,
} from '../recruitment/pipeline.js';

// ---------- transport ----------
/** Shared secret on every Job Board -> HRMS call. */
export const INTEGRATION_API_KEY_HEADER = 'x-bluetech-api-key';
/** `sha256=<hex HMAC of the raw body>` on every HRMS -> Job Board webhook. */
export const INTEGRATION_SIGNATURE_HEADER = 'x-bluetech-signature';
/** Correlates a request across both systems' logs. */
export const INTEGRATION_REQUEST_ID_HEADER = 'x-request-id';

export const HRMS_INTEGRATION_ROUTES = {
  company: '/integration/v1/company',
  jobs: '/integration/v1/jobs',
  job: '/integration/v1/jobs/:id',
  applications: '/integration/v1/applications',
  application: '/integration/v1/applications/:id',
  offerResponse: '/integration/v1/applications/:id/offer-response',
  withdraw: '/integration/v1/applications/:id/withdraw',
  applicationStatus: '/integration/v1/applications/status/:referenceCode',
} as const;

export const JOB_BOARD_WEBHOOK_PATH = '/integration/v1/webhooks/hrms';

/** Résumé upload rules, enforced by both the Job Board (first) and the HRMS (again). */
export const RESUME_FORM_FIELD = 'resume';
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

/** Webhook retry policy (exponential backoff: base * 2^(attempt-1), capped). */
export const WEBHOOK_RETRY = { maxAttempts: 8, baseDelayMs: 5_000, maxDelayMs: 15 * 60_000 } as const;

// ---------- HRMS -> Job Board data ----------
export interface CompanyProfile {
  company_name: string;
  tagline: string;
  about: string | null;
  open_roles: number;
  total_openings: number;
  departments: { name: string; open_roles: number }[];
}

export interface PublicJob {
  id: UUID;
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  summary: string;
  salary_min: number | null;
  salary_max: number | null;
  openings: number;
  published_at: ISODateTime | null;
  closes_at: ISODate | null;
}

export interface PublicJobDetail extends PublicJob {
  description: string;
  responsibilities: string[];
  requirements: string[];
  screening_questions: ScreeningQuestion[];
}

export interface PublicJobQuery {
  search?: string;
  department?: string;
  work_setup?: WorkSetup;
  employment_type?: EmploymentType;
  page?: number;
  pageSize?: number;
}

// ---------- Job Board -> HRMS: applying ----------
/**
 * Multipart form fields of POST /integration/v1/applications.
 * The résumé travels as the `resume` file part.
 */
export interface SubmitApplicationFields {
  job_id: UUID;
  /** The applicant's Job Board account id; HRMS treats it as an opaque reference. */
  applicant_ref: string;
  full_name: string;
  email: string;
  contact_number?: string | null;
  cover_letter?: string | null;
  /** JSON-encoded ScreeningAnswer[]. */
  answers: string;
}

export interface OfferResponseRequest {
  applicant_ref: string;
  accept: boolean;
}

export interface WithdrawRequest {
  applicant_ref: string;
  reason?: string | null;
}

// ---------- what an applicant may see about their application ----------
export interface ApplicantTimelineEntry {
  status: ApplicationStatus;
  label: string;
  note: string | null;
  at: ISODateTime;
}

export interface ApplicantOffer {
  basic_salary: number;
  allowance: number;
  start_date: ISODate | null;
  status: OfferStatus;
  extended_at: ISODateTime | null;
  responded_at: ISODateTime | null;
}

/** HRMS's applicant-safe view of one application (no ratings or internal notes). */
export interface ApplicantApplicationView {
  id: UUID;
  reference_code: string;
  applicant_ref: string;
  job: { id: UUID; title: string; department: string; location: string };
  status: ApplicationStatus;
  status_label: string;
  status_detail: string;
  next_step_at: ISODateTime | null;
  next_step_location: string | null;
  offer: ApplicantOffer | null;
  answers: ScreeningAnswer[];
  timeline: ApplicantTimelineEntry[];
  submitted_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Lightweight status lookup by reference code
 * (GET /integration/v1/applications/status/:referenceCode). Lets the Job Board
 * check where an application stands, e.g. to reconcile its mirror if a
 * webhook was missed, without the applicant_ref the full view needs.
 */
export interface ApplicationStatusLookup {
  application_id: UUID;
  reference_code: string;
  status: ApplicationStatus;
  status_label: string;
  offer_status: OfferStatus | null;
  /** hrms.employees.id, set once the applicant is hired. */
  employee_id: UUID | null;
  updated_at: ISODateTime;
}

/**
 * Portal admin's "Check HRMS status" result: the Job Board's mirrored status
 * next to the live HRMS status for one reference code.
 */
export interface HrmsStatusCheck {
  reference_code: string;
  /** The Job Board's copy, or null if the Job Board has no mirror row for this code. */
  job_board: {
    status: ApplicationStatus;
    status_label: string;
    job_title: string;
    last_synced_at: ISODateTime;
  } | null;
  hrms: ApplicationStatusLookup;
  /** True when the Job Board's copy matches the HRMS. */
  in_sync: boolean;
}

// ---------- HRMS -> Job Board webhooks ----------
export const HRMS_WEBHOOK_EVENTS = ['application.updated'] as const;
export type HrmsWebhookEventType = (typeof HRMS_WEBHOOK_EVENTS)[number];

export interface HrmsWebhookEvent {
  /** HRMS outbox id; the Job Board applies each event at most once. */
  event_id: UUID;
  event_type: HrmsWebhookEventType;
  occurred_at: ISODateTime;
  attempt: number;
  data: {
    change: { from: ApplicationStatus | null; to: ApplicationStatus; note: string | null };
    /** Current state at delivery time (later events supersede earlier ones). */
    application: ApplicantApplicationView;
  };
}

export interface WebhookAck {
  received: true;
  duplicate: boolean;
}
