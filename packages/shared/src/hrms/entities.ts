/** API-facing HRMS models. These are what System B's endpoints return. */

import type {
  AttendanceRow,
  CandidatesRow,
  EmployeesRow,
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
export type Candidate = CandidatesRow;

/** Minimal employee fields embedded in other resources. */
export type EmployeeSummary = Pick<
  Employee,
  'id' | 'employee_id' | 'full_name' | 'position' | 'department'
>;

/** Employee directory drawer: profile plus current salary. */
export interface EmployeeDetail extends Employee {
  salary: Salary | null;
}

export interface AttendanceWithEmployee extends Attendance {
  employee: EmployeeSummary;
}

/** A payroll row presented to an employee as a payslip. */
export interface Payslip extends Payroll {
  employee: EmployeeSummary;
}

/** Decoded auth session for System B. */
export interface HrmsSession {
  user: User;
  role: HrmsRole;
  /** Linked employee record (matched on email), when the user is an employee. */
  employee: EmployeeSummary | null;
}
