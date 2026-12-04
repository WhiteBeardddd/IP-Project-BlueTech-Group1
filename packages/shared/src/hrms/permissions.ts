/**
 * System B RBAC matrix. The backend enforces it per route; frontends use
 * `hasPermission` to hide navigation and actions a role can't perform.
 */

import { HRMS_ROLES, type HrmsRole } from './enums.js';

const HR_OFFICE = ['HRMS_ADMIN', 'HR_MANAGER', 'HR_STAFF'] as const;
const RECRUITERS = ['HRMS_ADMIN', 'HR_MANAGER', 'TALENT_ACQUISITION'] as const;

export const HRMS_PERMISSIONS = {
  /** User accounts and role assignment. */
  manageUsers: ['HRMS_ADMIN'],
  /** Company settings, departments, integration health. */
  manageSettings: ['HRMS_ADMIN'],
  /** Dashboard analytics. */
  viewDashboard: ['HRMS_ADMIN', 'HR_MANAGER', 'HR_STAFF', 'TALENT_ACQUISITION'],
  /** Read employees, salaries, attendance, payroll. */
  viewHrRecords: HR_OFFICE,
  /** Create/update those records, generate payroll. */
  editHrRecords: HR_OFFICE,
  /** Delete those records. */
  deleteHrRecords: ['HRMS_ADMIN', 'HR_MANAGER'],
  /** Create, publish and close job postings. */
  manageJobs: RECRUITERS,
  /** See applicants and move them through the pipeline, extend offers. */
  manageApplicants: RECRUITERS,
  /** Convert an accepted offer into an employee. */
  hireApplicants: ['HRMS_ADMIN', 'HR_MANAGER'],
  /** Onboarding checklists for new hires. */
  manageOnboarding: ['HRMS_ADMIN', 'HR_MANAGER', 'HR_STAFF', 'TALENT_ACQUISITION'],
  /** Own profile, attendance and payslips (/me/*). */
  selfService: HRMS_ROLES,
} as const satisfies Record<string, readonly HrmsRole[]>;

export type HrmsPermission = keyof typeof HRMS_PERMISSIONS;

export function hasPermission(role: HrmsRole, permission: HrmsPermission): boolean {
  return (HRMS_PERMISSIONS[permission] as readonly HrmsRole[]).includes(role);
}
