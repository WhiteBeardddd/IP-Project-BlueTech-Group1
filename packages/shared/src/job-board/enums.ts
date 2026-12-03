/** System A (Job Board) value sets and the recruitment pipeline rules. */

/** Ordered pipeline an application moves through. "Job Posting" is the job itself, not a stage. */
export const PIPELINE_STAGES = [
  'APPLIED',
  'SCREENING',
  'INITIAL_INTERVIEW',
  'TECHNICAL_EXAM',
  'FINAL_INTERVIEW',
  'OFFER',
  'RECOMMENDED_FOR_HIRE',
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/** Exits that can happen from any open stage. */
export const CLOSED_OUTCOMES = ['REJECTED', 'WITHDRAWN'] as const;
export type ClosedOutcome = (typeof CLOSED_OUTCOMES)[number];

export type ApplicationStatus = PipelineStage | ClosedOutcome;
export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  ...PIPELINE_STAGES,
  ...CLOSED_OUTCOMES,
];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: 'Application Received',
  SCREENING: 'Screening',
  INITIAL_INTERVIEW: 'Initial Interview',
  TECHNICAL_EXAM: 'Practical / Technical Exam',
  FINAL_INTERVIEW: 'Final Interview',
  OFFER: 'Offer Stage',
  RECOMMENDED_FOR_HIRE: 'Recommended for Hire',
  REJECTED: 'Not Selected',
  WITHDRAWN: 'Withdrawn',
};

export const OFFER_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const JOB_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'CLOSED', 'REJECTED'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_SETUPS = ['On-site', 'Hybrid', 'Remote'] as const;
export type WorkSetup = (typeof WORK_SETUPS)[number];

/** Applicants have no account, so only these two roles log in to System A. */
export const JOB_BOARD_ROLES = ['RECRUITER', 'JOB_BOARD_ADMIN'] as const;
export type JobBoardRole = (typeof JOB_BOARD_ROLES)[number];

export const RECRUITER_ACCOUNT_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED'] as const;
export type RecruiterAccountStatus = (typeof RECRUITER_ACCOUNT_STATUSES)[number];

/** Delivery state of the hand-off to System B. */
export const HRMS_SYNC_STATUSES = ['NOT_SENT', 'SENT', 'FAILED'] as const;
export type HrmsSyncStatus = (typeof HRMS_SYNC_STATUSES)[number];

// ---------- pipeline rules ----------

export function isClosed(status: ApplicationStatus): status is ClosedOutcome {
  return (CLOSED_OUTCOMES as readonly string[]).includes(status);
}

/** The stage after `stage`, or null at the end of the pipeline / for closed applications. */
export function nextStage(status: ApplicationStatus): PipelineStage | null {
  if (isClosed(status)) return null;
  const i = PIPELINE_STAGES.indexOf(status);
  return PIPELINE_STAGES[i + 1] ?? null;
}

/**
 * Recruiter-driven transitions: one step forward, or reject/withdraw from any open stage.
 * OFFER -> RECOMMENDED_FOR_HIRE additionally requires an accepted offer.
 */
export function canTransition(
  from: ApplicationStatus,
  to: ApplicationStatus,
  offerStatus?: OfferStatus | null,
): boolean {
  if (isClosed(from) || from === 'RECOMMENDED_FOR_HIRE') return false;
  if (isClosed(to)) return true;
  if (nextStage(from) !== to) return false;
  if (to === 'RECOMMENDED_FOR_HIRE') return offerStatus === 'ACCEPTED';
  return true;
}
