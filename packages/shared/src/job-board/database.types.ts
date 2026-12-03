/**
 * Supabase `Database` type for System A (Job Board), in `supabase gen types` shape,
 * for `createClient<JobBoardDatabase>(url, key)`.
 *
 * Mirrors packages/shared/sql/101_job_board_schema.sql. The API models in
 * entities.ts are assembled from these rows (offer and hrms_sync columns are
 * nested into objects; stage history comes from application_stage_changes).
 */

import type { ISODate, ISODateTime, UUID } from '../common.js';
import type { ScreeningAnswer, ScreeningQuestion } from './entities.js';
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

// ---------- accounts ----------
export type AccountsRow = {
  id: UUID;
  email: string;
  password: string;
  full_name: string;
  role: JobBoardRole;
  company_name: string | null;
  status: RecruiterAccountStatus;
  created_at: ISODateTime;
};
export type AccountsInsert = {
  id?: UUID;
  email: string;
  password: string;
  full_name: string;
  role?: JobBoardRole;
  company_name?: string | null;
  status?: RecruiterAccountStatus;
  created_at?: ISODateTime;
};
export type AccountsUpdate = Partial<AccountsInsert>;

// ---------- jobs ----------
export type JobsRow = {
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
  moderation_note: string | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  published_at: ISODateTime | null;
  closes_at: ISODate | null;
};
export type JobsInsert = {
  id?: UUID;
  recruiter_id: UUID;
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  description: string;
  requirements?: string[];
  salary_min?: number | null;
  salary_max?: number | null;
  screening_questions?: ScreeningQuestion[];
  status?: JobStatus;
  moderation_note?: string | null;
  created_at?: ISODateTime;
  updated_at?: ISODateTime;
  published_at?: ISODateTime | null;
  closes_at?: ISODate | null;
};
export type JobsUpdate = Partial<JobsInsert>;

// ---------- applications ----------
export type ApplicationsRow = {
  id: UUID;
  job_id: UUID;
  reference_code: string;
  status_token_hash: string;
  full_name: string;
  email: string;
  contact_number: string | null;
  resume_path: string;
  answers: ScreeningAnswer[];
  status: ApplicationStatus;
  offer_basic_salary: number | null;
  offer_allowance: number | null;
  offer_start_date: ISODate | null;
  offer_status: OfferStatus | null;
  offer_extended_at: ISODateTime | null;
  offer_responded_at: ISODateTime | null;
  hrms_sync_status: HrmsSyncStatus;
  hrms_candidate_id: UUID | null;
  hrms_sync_attempts: number;
  hrms_last_error: string | null;
  hrms_last_attempt_at: ISODateTime | null;
  hrms_next_attempt_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};
export type ApplicationsInsert = {
  id?: UUID;
  job_id: UUID;
  reference_code: string;
  status_token_hash: string;
  full_name: string;
  email: string;
  contact_number?: string | null;
  resume_path: string;
  answers?: ScreeningAnswer[];
  status?: ApplicationStatus;
  offer_basic_salary?: number | null;
  offer_allowance?: number | null;
  offer_start_date?: ISODate | null;
  offer_status?: OfferStatus | null;
  offer_extended_at?: ISODateTime | null;
  offer_responded_at?: ISODateTime | null;
  hrms_sync_status?: HrmsSyncStatus;
  hrms_candidate_id?: UUID | null;
  hrms_sync_attempts?: number;
  hrms_last_error?: string | null;
  hrms_last_attempt_at?: ISODateTime | null;
  hrms_next_attempt_at?: ISODateTime | null;
  created_at?: ISODateTime;
  updated_at?: ISODateTime;
};
export type ApplicationsUpdate = Partial<ApplicationsInsert>;

// ---------- application_stage_changes ----------
export type StageChangesRow = {
  id: UUID;
  application_id: UUID;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  changed_by: UUID | null;
  note: string | null;
  changed_at: ISODateTime;
};
export type StageChangesInsert = {
  id?: UUID;
  application_id: UUID;
  from_status?: ApplicationStatus | null;
  to_status: ApplicationStatus;
  changed_by?: UUID | null;
  note?: string | null;
  changed_at?: ISODateTime;
};
export type StageChangesUpdate = Partial<StageChangesInsert>;

export type TransitionApplicationArgs = {
  p_application_id: UUID;
  p_from: ApplicationStatus;
  p_to: ApplicationStatus;
  p_changed_by?: UUID | null;
  p_note?: string | null;
  p_offer_status?: OfferStatus | null;
};

// ---------- Supabase Database type ----------
export type JobBoardDatabase = {
  public: {
    Tables: {
      accounts: {
        Row: AccountsRow;
        Insert: AccountsInsert;
        Update: AccountsUpdate;
        Relationships: [];
      };
      jobs: {
        Row: JobsRow;
        Insert: JobsInsert;
        Update: JobsUpdate;
        Relationships: [
          {
            foreignKeyName: 'jobs_recruiter_id_fkey';
            columns: ['recruiter_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
        ];
      };
      applications: {
        Row: ApplicationsRow;
        Insert: ApplicationsInsert;
        Update: ApplicationsUpdate;
        Relationships: [
          {
            foreignKeyName: 'applications_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      application_stage_changes: {
        Row: StageChangesRow;
        Insert: StageChangesInsert;
        Update: StageChangesUpdate;
        Relationships: [
          {
            foreignKeyName: 'application_stage_changes_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'applications';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'application_stage_changes_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      transition_application: {
        Args: TransitionApplicationArgs;
        Returns: ApplicationsRow[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
