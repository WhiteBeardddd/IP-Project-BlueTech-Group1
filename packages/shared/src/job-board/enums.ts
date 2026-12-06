/** System A (Job Board) value sets. Recruitment stages live in recruitment/pipeline.ts. */

export const JOB_BOARD_ROLES = ['APPLICANT', 'PORTAL_ADMIN'] as const;
export type JobBoardRole = (typeof JOB_BOARD_ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const INTEGRATION_DIRECTIONS = ['OUTBOUND', 'INBOUND'] as const;
export type IntegrationDirection = (typeof INTEGRATION_DIRECTIONS)[number];

/** Systems the Job Board talks to. */
export type IntegrationTarget = 'HRMS' | 'BREVO' | 'GEMINI';
