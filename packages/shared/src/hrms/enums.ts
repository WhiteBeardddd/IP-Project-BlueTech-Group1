/**
 * Allowed values for HRMS varchar columns. Kept as `as const` arrays (not TS enums)
 * so they exist at runtime for validation/dropdowns and stay erasable syntax.
 * The SQL schema enforces the same lists with CHECK constraints.
 */

export const ATTENDANCE_STATUSES = ['Present', 'Late', 'Absent', 'On Leave'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const EMPLOYMENT_STATUSES = [
  'Probationary',
  'Regular',
  'Contractual',
  'Resigned',
  'Terminated',
] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];
/** Status assigned when an HR Manager approves a candidate. */
export const DEFAULT_EMPLOYMENT_STATUS: EmploymentStatus = 'Probationary';

export const HRMS_ROLES = ['HR_STAFF', 'HR_MANAGER', 'EMPLOYEE', 'HRMS_ADMIN'] as const;
export type HrmsRole = (typeof HRMS_ROLES)[number];

/** Lifecycle of a candidate received from the Job Board. */
export const CANDIDATE_REVIEW_STATUSES = ['Pending Review', 'Approved', 'Rejected'] as const;
export type CandidateReviewStatus = (typeof CANDIDATE_REVIEW_STATUSES)[number];
