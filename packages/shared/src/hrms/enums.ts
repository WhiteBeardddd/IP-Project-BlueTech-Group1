/**
 * Allowed values for HRMS varchar columns. Kept as `as const` arrays (not TS enums)
 * so they exist at runtime for validation/dropdowns and stay erasable syntax.
 * sql/201_hrms_schema.sql enforces the same lists with CHECK constraints.
 */

export const ATTENDANCE_STATUSES = ['Present', 'Late', 'Absent', 'On Leave'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Active and On Leave come from the CubeTech employee records and are kept as is. */
export const EMPLOYMENT_STATUSES = [
  'Probationary',
  'Regular',
  'Contractual',
  'Active',
  'On Leave',
  'Resigned',
  'Terminated',
] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];
/** Status given to a newly hired applicant. */
export const DEFAULT_EMPLOYMENT_STATUS: EmploymentStatus = 'Probationary';

export const HRMS_ROLES = [
  'HRMS_ADMIN',
  'HR_MANAGER',
  'HR_STAFF',
  'TALENT_ACQUISITION',
  'EMPLOYEE',
] as const;
export type HrmsRole = (typeof HRMS_ROLES)[number];

export const HRMS_ROLE_LABELS: Record<HrmsRole, string> = {
  HRMS_ADMIN: 'HRMS Admin',
  HR_MANAGER: 'HR Manager',
  HR_STAFF: 'HR Staff',
  TALENT_ACQUISITION: 'Talent Acquisition',
  EMPLOYEE: 'Employee',
};

export const ONBOARDING_CATEGORIES = [
  'Documents',
  'Government IDs',
  'Equipment',
  'Accounts',
  'Orientation',
] as const;
export type OnboardingCategory = (typeof ONBOARDING_CATEGORIES)[number];

/** Checklist created for every new hire. Due dates are offsets from the start date. */
export const DEFAULT_ONBOARDING_TASKS: readonly {
  title: string;
  category: OnboardingCategory;
  due_in_days: number;
}[] = [
  { title: 'Signed employment contract', category: 'Documents', due_in_days: 0 },
  { title: 'NBI / police clearance', category: 'Documents', due_in_days: 7 },
  { title: 'Medical certificate', category: 'Documents', due_in_days: 7 },
  { title: 'SSS number', category: 'Government IDs', due_in_days: 14 },
  { title: 'PhilHealth number', category: 'Government IDs', due_in_days: 14 },
  { title: 'Pag-IBIG MID number', category: 'Government IDs', due_in_days: 14 },
  { title: 'TIN (BIR Form 1902)', category: 'Government IDs', due_in_days: 14 },
  { title: 'Company ID photo taken', category: 'Equipment', due_in_days: 1 },
  { title: 'Laptop / workstation issued', category: 'Equipment', due_in_days: 1 },
  { title: 'HRMS employee login sent', category: 'Accounts', due_in_days: 0 },
  { title: 'Payroll bank account enrolled', category: 'Accounts', due_in_days: 14 },
  { title: 'Day-one orientation', category: 'Orientation', due_in_days: 0 },
];

export const OUTBOX_STATUSES = ['PENDING', 'SENT', 'FAILED'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];
