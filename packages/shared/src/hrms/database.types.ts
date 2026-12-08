/**
 * Supabase `Database` type for System B (HRMS), in the shape `supabase gen types`
 * produces, so it plugs into `createClient<Database, 'hrms'>(url, key, { db: { schema: 'hrms' } })`.
 *
 * Mirrors packages/shared/sql/201_hrms_schema.sql.
 *
 * Notes:
 * - `net_salary` on `salaries` and `payroll` is a generated column (read-only).
 * - `employees.employee_id` defaults to the next `EMP-0001`-style code.
 * - `numeric` comes back from PostgREST as a JSON number.
 */

import type { ISODate, ISODateTime, TimeString, UUID } from '../common.js';
import type {
  ApplicationStatus,
  EmploymentType,
  JobStatus,
  OfferStatus,
  ScreeningAnswer,
  ScreeningQuestion,
  WorkSetup,
} from '../recruitment/pipeline.js';
import type {
  AttendanceStatus,
  EmploymentStatus,
  HrmsRole,
  OnboardingCategory,
  OutboxStatus,
} from './enums.js';

/** Insert type: `Required` keys stay required, everything else becomes optional. */
type InsertOf<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Omit<Row, Required>>;

type Fk<Name extends string, Col extends string, Ref extends string, OneToOne extends boolean = false> = {
  foreignKeyName: Name;
  columns: [Col];
  isOneToOne: OneToOne;
  referencedRelation: Ref;
  referencedColumns: ['id'];
};

type Table<Row, Insert, Rel extends unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Insert>;
  Relationships: Rel;
};

// ---------- core HR ----------
export type UsersRow = {
  id: UUID;
  email: string;
  password: string;
  role: HrmsRole;
  full_name: string | null;
  must_change_password: boolean;
  created_at: ISODateTime;
};
export type UsersInsert = InsertOf<UsersRow, 'email' | 'password'>;
export type UsersUpdate = Partial<UsersInsert>;

export type EmployeesRow = {
  id: UUID;
  employee_id: string;
  full_name: string;
  email: string;
  contact_number: string | null;
  position: string;
  department: string;
  date_hired: ISODate;
  employment_status: EmploymentStatus;
  created_at: ISODateTime;
};
export type EmployeesInsert = InsertOf<EmployeesRow, 'full_name' | 'email' | 'position' | 'department'>;
export type EmployeesUpdate = Partial<EmployeesInsert>;

export type SalariesRow = {
  id: UUID;
  employee_id: UUID;
  basic_salary: number;
  allowance: number;
  deductions: number;
  net_salary: number;
  updated_at: ISODateTime;
};
export type SalariesInsert = InsertOf<Omit<SalariesRow, 'net_salary'>, 'employee_id'>;
export type SalariesUpdate = Partial<SalariesInsert>;

export type AttendanceRow = {
  id: UUID;
  employee_id: UUID;
  date: ISODate;
  time_in: TimeString | null;
  time_out: TimeString | null;
  status: AttendanceStatus;
  created_at: ISODateTime;
};
export type AttendanceInsert = InsertOf<AttendanceRow, 'employee_id' | 'status'>;
export type AttendanceUpdate = Partial<AttendanceInsert>;

export type PayrollRow = {
  id: UUID;
  employee_id: UUID;
  basic_salary: number;
  allowance: number;
  deductions: number;
  net_salary: number;
  payroll_date: ISODate;
  created_at: ISODateTime;
};
export type PayrollInsert = InsertOf<
  Omit<PayrollRow, 'net_salary'>,
  'employee_id' | 'basic_salary' | 'payroll_date'
>;
export type PayrollUpdate = Partial<PayrollInsert>;

// ---------- configuration ----------
export type CompanySettingsRow = {
  id: number;
  company_name: string;
  tagline: string;
  about: string | null;
  hr_contact_email: string | null;
  probation_months: number;
  updated_at: ISODateTime;
};

export type DepartmentsRow = {
  id: UUID;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: ISODateTime;
};

// ---------- recruitment ----------
export type JobsRow = {
  id: UUID;
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  summary: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  salary_min: number | null;
  salary_max: number | null;
  openings: number;
  screening_questions: ScreeningQuestion[];
  status: JobStatus;
  created_by: UUID | null;
  published_at: ISODateTime | null;
  closes_at: ISODate | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};
export type JobsInsert = InsertOf<
  JobsRow,
  'title' | 'department' | 'location' | 'work_setup' | 'employment_type' | 'description'
>;

export type ApplicationsRow = {
  id: UUID;
  job_id: UUID;
  reference_code: string;
  applicant_ref: string;
  full_name: string;
  email: string;
  contact_number: string | null;
  resume_path: string;
  cover_letter: string | null;
  answers: ScreeningAnswer[];
  status: ApplicationStatus;
  rating: number | null;
  next_step_at: ISODateTime | null;
  next_step_location: string | null;
  offer_basic_salary: number | null;
  offer_allowance: number | null;
  offer_start_date: ISODate | null;
  offer_status: OfferStatus | null;
  offer_extended_at: ISODateTime | null;
  offer_responded_at: ISODateTime | null;
  employee_id: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};
export type ApplicationsInsert = InsertOf<
  ApplicationsRow,
  'job_id' | 'reference_code' | 'applicant_ref' | 'full_name' | 'email' | 'resume_path'
>;

export type ApplicationEventsRow = {
  id: UUID;
  application_id: UUID;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  note: string | null;
  visible_to_applicant: boolean;
  actor: 'HR' | 'APPLICANT' | 'SYSTEM';
  changed_by: UUID | null;
  created_at: ISODateTime;
};

export type ApplicationNotesRow = {
  id: UUID;
  application_id: UUID;
  author_id: UUID | null;
  author_email: string | null;
  body: string;
  created_at: ISODateTime;
};

export type OnboardingTasksRow = {
  id: UUID;
  employee_id: UUID;
  title: string;
  category: OnboardingCategory;
  sort_order: number;
  due_date: ISODate | null;
  done_at: ISODateTime | null;
  done_by: UUID | null;
  created_at: ISODateTime;
};

export type OutboxRow = {
  id: UUID;
  event_type: string;
  application_id: UUID | null;
  data: Record<string, unknown>;
  status: OutboxStatus;
  attempts: number;
  next_attempt_at: ISODateTime | null;
  last_error: string | null;
  created_at: ISODateTime;
  sent_at: ISODateTime | null;
};

export type ActivityLogRow = {
  id: UUID;
  actor_email: string | null;
  action: string;
  summary: string;
  entity_id: UUID | null;
  created_at: ISODateTime;
};

type ToEmployees<N extends string> = Fk<N, 'employee_id', 'employees'>;

export type Database = {
  hrms: {
    Tables: {
      users: Table<UsersRow, UsersInsert>;
      employees: Table<EmployeesRow, EmployeesInsert>;
      salaries: Table<SalariesRow, SalariesInsert, [Fk<'salaries_employee_id_fkey', 'employee_id', 'employees', true>]>;
      attendance: Table<AttendanceRow, AttendanceInsert, [ToEmployees<'attendance_employee_id_fkey'>]>;
      payroll: Table<PayrollRow, PayrollInsert, [ToEmployees<'payroll_employee_id_fkey'>]>;
      company_settings: Table<CompanySettingsRow, Partial<CompanySettingsRow>>;
      departments: Table<DepartmentsRow, InsertOf<DepartmentsRow, 'name'>>;
      jobs: Table<JobsRow, JobsInsert>;
      applications: Table<
        ApplicationsRow,
        ApplicationsInsert,
        [Fk<'applications_job_id_fkey', 'job_id', 'jobs'>, ToEmployees<'applications_employee_id_fkey'>]
      >;
      application_events: Table<
        ApplicationEventsRow,
        InsertOf<ApplicationEventsRow, 'application_id' | 'to_status'>,
        [Fk<'application_events_application_id_fkey', 'application_id', 'applications'>]
      >;
      application_notes: Table<
        ApplicationNotesRow,
        InsertOf<ApplicationNotesRow, 'application_id' | 'body'>,
        [Fk<'application_notes_application_id_fkey', 'application_id', 'applications'>]
      >;
      onboarding_tasks: Table<
        OnboardingTasksRow,
        InsertOf<OnboardingTasksRow, 'employee_id' | 'title' | 'category'>,
        [ToEmployees<'onboarding_tasks_employee_id_fkey'>]
      >;
      outbox: Table<
        OutboxRow,
        InsertOf<OutboxRow, 'event_type'>,
        [Fk<'outbox_application_id_fkey', 'application_id', 'applications'>]
      >;
      activity_log: Table<ActivityLogRow, InsertOf<ActivityLogRow, 'action' | 'summary'>>;
    };
    Views: { [_ in never]: never };
    Functions: {
      reapply_application: {
        Args: {
          p_application_id: UUID;
          p_applicant_ref: string;
          p_expected_updated_at: ISODateTime;
          p_full_name: string;
          p_email: string;
          p_contact_number: string | null;
          p_cover_letter: string | null;
          p_resume_path: string;
          p_answers: ScreeningAnswer[];
        };
        Returns: ApplicationsRow[];
      };
      transition_application: {
        Args: {
          p_application_id: UUID;
          p_from: ApplicationStatus;
          p_to: ApplicationStatus;
          p_changed_by?: UUID | null;
          p_actor?: 'HR' | 'APPLICANT' | 'SYSTEM';
          p_note?: string | null;
          p_visible?: boolean;
          p_offer_status?: OfferStatus | null;
          p_next_step_at?: ISODateTime | null;
          p_next_step_location?: string | null;
        };
        Returns: ApplicationsRow[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export const HRMS_DB_SCHEMA = 'hrms' as const;
export type TableName = keyof Database['hrms']['Tables'];
export type Tables<T extends TableName> = Database['hrms']['Tables'][T]['Row'];
export type TablesInsert<T extends TableName> = Database['hrms']['Tables'][T]['Insert'];
export type TablesUpdate<T extends TableName> = Database['hrms']['Tables'][T]['Update'];
