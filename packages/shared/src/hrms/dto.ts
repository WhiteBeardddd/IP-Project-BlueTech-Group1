/**
 * Request bodies and query params for System B (HRMS) endpoints.
 * Backends implement these as class-validator classes (`implements CreateEmployeeDto`);
 * frontends use them directly to type fetch calls.
 */

import type { ISODate, ISODateTime, PaginationQuery, TimeString, UUID } from '../common.js';
import type { OnboardingCategory as OnboardingTaskCategory } from './enums.js';
import type {
  ApplicationStatus,
  EmploymentType,
  JobStatus,
  ScreeningQuestion,
  WorkSetup,
} from '../recruitment/pipeline.js';
import type { HrmsSession, Payroll } from './entities.js';
import type { AttendanceStatus, EmploymentStatus, HrmsRole } from './enums.js';

// ---------- auth / users ----------
export interface LoginDto {
  email: string;
  password: string;
}
export interface LoginResponse {
  /** Send as `Authorization: Bearer <token>`. */
  access_token: string;
  token_type: 'Bearer';
  /** Seconds until the token expires. */
  expires_in: number;
  session: HrmsSession;
}
/** Claims inside System B's access token. */
export interface HrmsJwtPayload {
  sub: UUID;
  email: string;
  role: HrmsRole;
}
export interface CreateUserDto {
  email: string;
  full_name?: string | null;
  /** Plain text in the request; the backend hashes it before insert. */
  password: string;
  /** Defaults to EMPLOYEE. */
  role?: HrmsRole;
}
export interface UpdateUserDto {
  email?: string;
  full_name?: string | null;
  password?: string;
  role?: HrmsRole;
}

// ---------- employees ----------
export interface CreateEmployeeDto {
  full_name: string;
  email: string;
  contact_number?: string | null;
  position: string;
  department: string;
  date_hired?: ISODate;
  employment_status?: EmploymentStatus;
}
export type UpdateEmployeeDto = Partial<CreateEmployeeDto>;

export interface EmployeeQuery extends PaginationQuery {
  /** Matches full_name, email or employee_id. */
  search?: string;
  department?: string;
  employment_status?: EmploymentStatus;
}

// ---------- salaries ----------
export interface CreateSalaryDto {
  employee_id: UUID;
  basic_salary: number;
  allowance?: number;
  deductions?: number;
}
export type UpdateSalaryDto = Partial<Omit<CreateSalaryDto, 'employee_id'>>;

// ---------- attendance ----------
export interface CreateAttendanceDto {
  employee_id: UUID;
  date: ISODate;
  time_in?: TimeString | null;
  time_out?: TimeString | null;
  status: AttendanceStatus;
}
export type UpdateAttendanceDto = Partial<Omit<CreateAttendanceDto, 'employee_id'>>;

export interface AttendanceQuery extends PaginationQuery {
  employee_id?: UUID;
  status?: AttendanceStatus;
  /** Inclusive range on `date`. */
  from?: ISODate;
  to?: ISODate;
}

// ---------- payroll ----------
/** Omitted amounts are copied from the employee's current `salaries` row. */
export interface CreatePayrollDto {
  employee_id: UUID;
  payroll_date: ISODate;
  basic_salary?: number;
  allowance?: number;
  deductions?: number;
}
export type UpdatePayrollDto = Partial<Omit<CreatePayrollDto, 'employee_id'>>;

/** Generate payroll rows for many employees at once from their salary records. */
export interface GeneratePayrollRunDto {
  payroll_date: ISODate;
  /** Defaults to every employee who isn't Resigned/Terminated. */
  employee_ids?: UUID[];
}

export interface GeneratePayrollRunResponse {
  payroll_date: ISODate;
  created: Payroll[];
  /** Employees left out of the run, and why. */
  skipped: { employee_id: UUID; reason: 'no_salary_record' | 'already_generated' }[];
}

export interface PayrollQuery extends PaginationQuery {
  employee_id?: UUID;
  from?: ISODate;
  to?: ISODate;
}

// ---------- recruitment: jobs ----------
export interface CreateJobDto {
  title: string;
  department: string;
  location: string;
  work_setup: WorkSetup;
  employment_type: EmploymentType;
  summary?: string;
  description: string;
  responsibilities?: string[];
  requirements?: string[];
  salary_min?: number | null;
  salary_max?: number | null;
  openings?: number;
  screening_questions?: ScreeningQuestion[];
  closes_at?: ISODate | null;
}
export type UpdateJobDto = Partial<CreateJobDto>;

export interface SetJobStatusDto {
  status: JobStatus;
}

export interface JobQuery extends PaginationQuery {
  status?: JobStatus;
  department?: string;
  search?: string;
}

// ---------- recruitment: applicants ----------
export interface ApplicationQuery extends PaginationQuery {
  job_id?: UUID;
  status?: ApplicationStatus;
  /** Matches name, email or reference code. */
  search?: string;
}

export interface MoveStageDto {
  to: ApplicationStatus;
  /** Shown to the applicant on the Job Board unless `internal` is true. */
  note?: string;
  internal?: boolean;
  /** For interview / exam stages. */
  next_step_at?: ISODateTime | null;
  next_step_location?: string | null;
}

export interface ExtendOfferDto {
  basic_salary: number;
  allowance?: number;
  start_date?: ISODate | null;
  note?: string;
}

/** HR Manager's final step; defaults come from the job and the accepted offer. */
export interface HireApplicantDto {
  position?: string;
  department?: string;
  date_hired?: ISODate;
  employment_status?: EmploymentStatus;
  basic_salary?: number;
  allowance?: number;
}

export interface AddApplicationNoteDto {
  body: string;
}

export interface RateApplicationDto {
  rating: number | null;
}

// ---------- onboarding ----------
export interface CreateOnboardingTaskDto {
  title: string;
  category: OnboardingTaskCategory;
  due_date?: ISODate | null;
}
export interface UpdateOnboardingTaskDto {
  done?: boolean;
  title?: string;
  due_date?: ISODate | null;
}

// ---------- settings ----------
export interface UpdateCompanySettingsDto {
  company_name?: string;
  tagline?: string;
  about?: string | null;
  hr_contact_email?: string | null;
  probation_months?: number;
}

export interface CreateDepartmentDto {
  name: string;
  description?: string | null;
}
export interface UpdateDepartmentDto {
  name?: string;
  description?: string | null;
  is_active?: boolean;
}

export interface ChangePasswordDto {
  current_password: string;
  new_password: string;
}
