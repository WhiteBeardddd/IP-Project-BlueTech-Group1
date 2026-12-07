/**
 * Contract for the System A -> System B hand-off.
 *
 * When an application reaches RECOMMENDED_FOR_HIRE, System A POSTs
 * `RecommendCandidatePayload` to System B at `POST /candidates/recommend`
 * with the shared secret in the `x-bluetech-api-key` header.
 *
 * System B inserts a `candidates` row with status "Pending Review".
 * The call is idempotent on `source.application_id`: resending returns the
 * existing candidate with `duplicate: true` instead of creating another row.
 */

import type { ISODate, ISODateTime, UUID } from '../common.js';
import type { CandidateReviewStatus } from '../hrms/enums.js';

export const RECOMMEND_CANDIDATE_PATH = '/candidates/recommend';
export const INTEGRATION_API_KEY_HEADER = 'x-bluetech-api-key';
export const RECOMMEND_CANDIDATE_EVENT = 'candidate.recommended_for_hire';
export const RECOMMEND_CANDIDATE_VERSION = 1;

export interface RecommendCandidatePayload {
  event: typeof RECOMMEND_CANDIDATE_EVENT;
  version: typeof RECOMMEND_CANDIDATE_VERSION;
  sent_at: ISODateTime;
  source: {
    system: 'job-board';
    application_id: UUID;
    reference_code: string;
    job_id: UUID;
  };
  candidate: {
    full_name: string;
    email: string;
    contact_number: string | null;
    resume_url: string | null;
  };
  position: {
    title: string;
    department: string;
  };
  offer: {
    basic_salary: number;
    allowance: number;
    start_date: ISODate | null;
  };
  recruiter: {
    name: string;
    email: string;
  };
  /** Optional recruiter summary carried into the HR review screen. */
  notes?: string | null;
}

export interface RecommendCandidateResponse {
  candidate_id: UUID;
  status: CandidateReviewStatus;
  /** True when this application had already been received. */
  duplicate: boolean;
}

/** Retry policy System A should use for the dispatch (exponential backoff). */
export const RECOMMEND_RETRY = {
  maxAttempts: 5,
  baseDelayMs: 2_000,
} as const;

/**
 * System A -> System B status lookup: `GET /candidates/status/:referenceCode`
 * with the same `x-bluetech-api-key` header. 404 if the reference code was
 * never handed off.
 */
export const CANDIDATE_STATUS_PATH = '/candidates/status/:referenceCode';

export interface CandidateStatusResponse {
  candidate_id: UUID;
  reference_code: string;
  status: CandidateReviewStatus;
  reviewed_at: ISODateTime | null;
  /** employees.id, set once HR approves. */
  employee_id: UUID | null;
}
