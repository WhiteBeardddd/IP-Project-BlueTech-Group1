/** API-facing HRMS models. These are what System B's endpoints return. */

import type { ISODate, UUID } from '../common.js';
import type { ApplicationStatus } from '../recruitment/pipeline.js';
import type {
  ActivityLogRow,
  ApplicationEventsRow,
  ApplicationNotesRow,
  ApplicationsRow,
  AttendanceRow,
  CompanySettingsRow,
  DepartmentsRow,
  EmployeesRow,
  JobsRow,
  OnboardingTasksRow,
  OutboxRow,
  PayrollRow,
  SalariesRow,
  UsersRow,
} from './database.types.js';
import type { HrmsRole } from './enums.js';

/** A user as returned by the API — the password hash never leaves the backend. */
export type User = Omit<UsersRow, 'password'>;

export type Employee = EmployeesRow;
export type Salary = SalariesRow;
export type Attendance = AttendanceRow;
export type Payroll = PayrollRow;
export type CompanySettings = CompanySettingsRow;
export type Department = DepartmentsRow;
export type OnboardingTask = OnboardingTasksRow;
export type ActivityEntry = ActivityLogRow;
export type OutboxEntry = OutboxRow;

/** Minimal employee fields embedded in other resources. */
export type EmployeeSummary = Pick<
  Employee,
  'id' | 'employee_id' | 'full_name' | 'position' | 'department'
>;

/** Employee directory drawer: profile, current salary and onboarding progress. */
export interface EmployeeDetail extends Employee {
  salary: Salary | null;
  onboarding: { total: number; done: number };
}

export interface AttendanceWithEmployee extends Attendance {
  employee: EmployeeSummary;
}

/** A payroll row presented to an employee as a payslip. */
export interface Payslip extends Payroll {
  employee: EmployeeSummary;
}

/** Salary row joined to its employee (salaries page). */
export interface SalaryWithEmployee extends Salary {
  employee: EmployeeSummary & { employment_status: Employee['employment_status'] };
}

/** Decoded auth session for System B. */
export interface HrmsSession {
  user: User;
  role: HrmsRole;
  /** Linked employee record (matched on email), when the user is an employee. */
  employee: EmployeeSummary | null;
}

// ---------- recruitment ----------
export interface Job extends JobsRow {
  /** Counts by status, for the jobs table and board header. */
  applicant_count: number;
  active_count: number;
}

/** Card on the recruitment board. */
export type ApplicationCard = Pick<
  ApplicationsRow,
  | 'id'
  | 'reference_code'
  | 'full_name'
  | 'email'
  | 'status'
  | 'rating'
  | 'next_step_at'
  | 'offer_status'
  | 'created_at'
  | 'updated_at'
> & { job: { id: UUID; title: string; department: string } };

export type ApplicationEvent = ApplicationEventsRow & { changed_by_email: string | null };
export type ApplicationNote = ApplicationNotesRow;

export interface ApplicationDetail extends Omit<ApplicationsRow, 'resume_path'> {
  job: Pick<JobsRow, 'id' | 'title' | 'department' | 'location' | 'screening_questions'>;
  /** Short-lived signed URL for the résumé. */
  resume_url: string | null;
  events: ApplicationEvent[];
  notes: ApplicationNote[];
  employee: EmployeeSummary | null;
}

export interface HireResult {
  application: ApplicationDetail;
  employee: Employee;
  salary: Salary;
  onboarding: OnboardingTask[];
  /** Email the employee login was created for (null if an account already existed). */
  account_created_for: string | null;
  /** True when the invite email went out through Brevo. */
  invite_emailed: boolean;
  /** Only set when a login was created but the invite could not be emailed. */
  temporary_password: string | null;
}

export interface OnboardingOverviewRow {
  employee: EmployeeSummary & { date_hired: ISODate };
  total: number;
  done: number;
  next_due: ISODate | null;
}

// ---------- dashboard (CubeTech-style analytics) ----------
export interface DashboardStats {
  employees: { total: number; active: number; probationary: number; on_leave_today: number };
  payroll: { monthly_total: number; last_run_date: ISODate | null; last_run_total: number };
  recruitment: {
    open_jobs: number;
    active_applicants: number;
    offers_pending: number;
    hired_this_month: number;
    by_stage: { status: ApplicationStatus; count: number }[];
  };
  onboarding_in_progress: number;
}

export interface AttendanceTrendPoint {
  date: ISODate;
  present: number;
  late: number;
  absent: number;
  on_leave: number;
}

export interface PayrollTrendPoint {
  month: string; // YYYY-MM
  total: number;
}

export interface DepartmentBreakdown {
  department: string;
  employees: number;
  monthly_payroll: number;
}

export interface TodaySnapshot {
  date: ISODate;
  present: number;
  late: number;
  absent: number;
  on_leave: number;
  not_recorded: number;
  holiday: PublicHoliday | null;
}

// ---------- external: Nager.Date public holidays ----------
export interface PublicHoliday {
  date: ISODate;
  name: string;
  local_name: string;
  /** e.g. "Public", "Bank", "Observance". */
  types: string[];
}

export interface IntegrationHealth {
  job_board_url: string | null;
  outbox: { pending: number; failed: number; sent_last_24h: number };
  recent: OutboxEntry[];
  brevo_configured: boolean;
}
