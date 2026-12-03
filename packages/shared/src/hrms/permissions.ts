/**
 * System B RBAC matrix. The backend enforces it per route; frontends can use
 * `hasPermission` to hide actions a role can't perform.
 */

import { HRMS_ROLES, type HrmsRole } from './enums.js';

const HR_OFFICE = ['HR_STAFF', 'HR_MANAGER', 'HRMS_ADMIN'] as const;

export const HRMS_PERMISSIONS = {
  /** User accounts and role assignment. */
  manageUsers: ['HRMS_ADMIN'],
  /** Read employees, salaries, attendance, payroll. */
  viewHrRecords: HR_OFFICE,
  /** Create/update those records, generate payroll. */
  editHrRecords: HR_OFFICE,
  /** Delete those records. */
  deleteHrRecords: ['HR_MANAGER', 'HRMS_ADMIN'],
  /** See the "Recommended for Hire" inbox. */
  viewCandidates: HR_OFFICE,
  /** Approve or reject candidates. */
  reviewCandidates: ['HR_MANAGER'],
  /** Own profile, attendance and payslips (/me/*). */
  selfService: HRMS_ROLES,
} as const satisfies Record<string, readonly HrmsRole[]>;

export type HrmsPermission = keyof typeof HRMS_PERMISSIONS;

export function hasPermission(role: HrmsRole, permission: HrmsPermission): boolean {
  return (HRMS_PERMISSIONS[permission] as readonly HrmsRole[]).includes(role);
}
