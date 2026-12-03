/** System A (Job Board) models as returned by its API. */

import type { ISODate, ISODateTime, UUID } from '../common.js';
import type {
  ApplicationStatus,
  EmploymentType,
  HrmsSyncStatus,
  JobBoardRole,
  JobStatus,
  OfferStatus,
  RecruiterAccountStatus,
  WorkSetup,
} from './enums.js';

export interface JobBoardAccount {
  id: UUID;
  email: string;
  full_name: string;
  role: JobBoardRole;
  /** Company the recruiter represents (null for admins). */
  company_name: string | null;
  status: RecruiterAccountStatus;
  created_at: ISODateTime;
}

export interface ScreeningQuestion {
  id: string;
  prompt: string;
  required: boolean;
}

export interface JobPosting {
  id: UUID;
  recruiter_id: UUID;
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  description: string;
  requirements: string[];
  salary_min: number | null;
  salary_max: number | null;
  screening_questions: ScreeningQuestion[];
  status: JobStatus;
  /** Admin's reason when a posting is rejected or taken down. */
  moderation_note: string | null;
  created_at: ISODateTime;
  published_at: ISODateTime | null;
  closes_at: ISODate | null;
}

/** Public listing card — what applicants see without logging in. */
export type JobListing = Pick<
  JobPosting,
  | 'id'
  | 'title'
  | 'department'
  | 'location'
  | 'work_setup'
  | 'employment_type'
  | 'salary_min'
  | 'salary_max'
  | 'published_at'
  | 'closes_at'
> & { company_name: string };

export interface JobDetail extends JobListing {
  description: string;
  requirements: string[];
  screening_questions: ScreeningQuestion[];
}

export interface ScreeningAnswer {
  question_id: string;
  answer: string;
}

export interface StageChange {
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changed_by: UUID | null;
  note: string | null;
  changed_at: ISODateTime;
}

export interface JobOffer {
  basic_salary: number;
  allowance: number;
  start_date: ISODate | null;
  status: OfferStatus;
  extended_at: ISODateTime;
  responded_at: ISODateTime | null;
}

export interface HrmsSync {
  status: HrmsSyncStatus;
  /** candidates.id returned by System B. */
  candidate_id: UUID | null;
  attempts: number;
  last_error: string | null;
  last_attempt_at: ISODateTime | null;
}

export interface Application {
  id: UUID;
  job_id: UUID;
  /** Human-friendly code shown to the applicant, e.g. "BT-7K3Q9X". */
  reference_code: string;
  full_name: string;
  email: string;
  contact_number: string | null;
  resume_url: string;
  answers: ScreeningAnswer[];
  status: ApplicationStatus;
  stage_history: StageChange[];
  offer: JobOffer | null;
  hrms_sync: HrmsSync;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Recruiter's pipeline/kanban card. */
export type ApplicationCard = Pick<
  Application,
  'id' | 'reference_code' | 'full_name' | 'email' | 'status' | 'updated_at'
> & { job_title: string };

/**
 * Public status page behind the applicant's unique link.
 * Exposes no recruiter notes or internal history.
 */
export interface ApplicationStatusView {
  reference_code: string;
  job_title: string;
  company_name: string;
  status: ApplicationStatus;
  status_label: string;
  /** Present once an offer has been extended; `status` says whether it's still awaiting a response. */
  offer: Pick<JobOffer, 'basic_salary' | 'allowance' | 'start_date' | 'status'> | null;
  submitted_at: ISODateTime;
  updated_at: ISODateTime;
}
