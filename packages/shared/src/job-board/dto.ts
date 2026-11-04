/** Request bodies and query params for System A (Job Board) endpoints. */

import type { ISODate, PaginationQuery } from '../common.js';
import type {
  ApplicationStatus,
  EmploymentType,
  JobBoardRole,
  JobStatus,
  RecruiterAccountStatus,
  WorkSetup,
} from './enums.js';
import type { JobBoardAccount, ScreeningAnswer, ScreeningQuestion } from './entities.js';

// ---------- auth ----------
export interface JobBoardLoginDto {
  email: string;
  password: string;
}
export interface JobBoardLoginResponse {
  /** Send as `Authorization: Bearer <token>`. */
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  account: JobBoardAccount;
}
/** Claims inside System A's access token. */
export interface JobBoardJwtPayload {
  sub: string;
  email: string;
  role: JobBoardRole;
}
export interface RegisterRecruiterDto {
  email: string;
  password: string;
  full_name: string;
  company_name: string;
}

// ---------- jobs ----------
export interface CreateJobDto {
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  description: string;
  requirements: string[];
  salary_min?: number | null;
  salary_max?: number | null;
  screening_questions?: ScreeningQuestion[];
  closes_at?: ISODate | null;
}
export type UpdateJobDto = Partial<CreateJobDto>;

export const JOB_SORTS = ['newest', 'title'] as const;
export type JobSort = (typeof JOB_SORTS)[number];

export interface JobQuery extends PaginationQuery {
  /** Matches title, department or location. */
  search?: string;
  /** Matches location only. */
  location?: string;
  department?: string;
  /** Public listings only; defaults to newest. */
  sort?: JobSort;
  employment_type?: EmploymentType;
  work_setup?: WorkSetup;
  /** Recruiter/admin views only; public listings are always PUBLISHED. */
  status?: JobStatus;
}

// ---------- applications (public) ----------
/**
 * Sent as multipart/form-data: these fields plus a `resume` file part.
 * `answers` is JSON-encoded in the form field.
 */
export interface SubmitApplicationDto {
  full_name: string;
  email: string;
  contact_number?: string;
  answers: ScreeningAnswer[];
}
export const RESUME_FORM_FIELD = 'resume';
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export interface SubmitApplicationResponse {
  reference_code: string;
  /** Unique, unguessable link to the public status page (also emailed). */
  status_url: string;
}

/** Applicant accepts or declines an offer from their status link. */
export interface RespondToOfferDto {
  accept: boolean;
}

// ---------- applications (recruiter) ----------
export interface ApplicationQuery extends PaginationQuery {
  job_id?: string;
  status?: ApplicationStatus;
  search?: string;
}

export interface MoveStageDto {
  to: ApplicationStatus;
  note?: string;
}

export interface ExtendOfferDto {
  basic_salary: number;
  allowance?: number;
  start_date?: ISODate;
}

// ---------- admin moderation ----------
export interface ModerateJobDto {
  status: Extract<JobStatus, 'PUBLISHED' | 'REJECTED' | 'CLOSED'>;
  moderation_note?: string;
}
export interface ModerateRecruiterDto {
  status: RecruiterAccountStatus;
}
