/**
 * Request bodies and query params for System B (HRMS) endpoints.
 * Backends implement these as class-validator classes (`implements CreateEmployeeDto`);
 * frontends use them directly to type fetch calls.
 */

import type { ISODate, PaginationQuery, TimeString, UUID } from '../common.js';
import type { Candidate, Employee, HrmsSession, Payroll, Salary } from './entities.js';
import type {
  AttendanceStatus,
  CandidateReviewStatus,
  EmploymentStatus,
  HrmsRole,
} from './enums.js';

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
  /** Plain text in the request; the backend hashes it before insert. */
  password: string;
  /** Defaults to EMPLOYEE. */
  role?: HrmsRole;
}
export interface UpdateUserDto {
  email?: string;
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

// ---------- candidates (HR Manager review) ----------
export interface CandidateQuery extends PaginationQuery {
  status?: CandidateReviewStatus;
  search?: string;
}

/** Fields the HR Manager can adjust at approval; defaults come from the candidate's offer. */
export interface ApproveCandidateDto {
  position?: string;
  department?: string;
  date_hired?: ISODate;
  employment_status?: EmploymentStatus;
  basic_salary?: number;
  allowance?: number;
  review_notes?: string;
}

export interface RejectCandidateDto {
  review_notes: string;
}

export interface ApproveCandidateResponse {
  candidate: Candidate;
  employee: Employee;
  salary: Salary;
}
