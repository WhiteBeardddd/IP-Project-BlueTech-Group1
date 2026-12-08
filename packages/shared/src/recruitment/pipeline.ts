/**
 * Recruitment pipeline, shared by both systems.
 *
 * The HRMS owns applications and enforces these rules; the Job Board uses the
 * labels and descriptions to show applicants where they stand.
 */

export const PIPELINE_STAGES = [
  'APPLIED',
  'SCREENING',
  'INITIAL_INTERVIEW',
  'TECHNICAL_EXAM',
  'FINAL_INTERVIEW',
  'OFFER',
  'HIRED',
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/** Exits possible from any open stage. */
export const CLOSED_OUTCOMES = ['REJECTED', 'WITHDRAWN'] as const;
export type ClosedOutcome = (typeof CLOSED_OUTCOMES)[number];

/** First submission plus two reapplications after withdrawal. Mirrors SQL migration 205. */
export const MAX_APPLICATION_SUBMISSIONS = 3;

export type ApplicationStatus = PipelineStage | ClosedOutcome;
export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  ...PIPELINE_STAGES,
  ...CLOSED_OUTCOMES,
];

/** Stages an applicant is scheduled for (interview / exam): HR can attach a date and place. */
export const SCHEDULED_STAGES: readonly ApplicationStatus[] = [
  'INITIAL_INTERVIEW',
  'TECHNICAL_EXAM',
  'FINAL_INTERVIEW',
];

/** Labels HR sees. */
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: 'Applied',
  SCREENING: 'Screening',
  INITIAL_INTERVIEW: 'Initial Interview',
  TECHNICAL_EXAM: 'Technical Exam',
  FINAL_INTERVIEW: 'Final Interview',
  OFFER: 'Offer',
  HIRED: 'Hired',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

/** Wording the applicant sees on the Job Board. */
export const APPLICANT_STATUS_COPY: Record<ApplicationStatus, { label: string; detail: string }> = {
  APPLIED: {
    label: 'Application received',
    detail: 'Our Talent Acquisition team has your application and will review it shortly.',
  },
  SCREENING: {
    label: 'Under review',
    detail: 'A recruiter is reviewing your résumé and screening answers.',
  },
  INITIAL_INTERVIEW: {
    label: 'Initial interview',
    detail: 'You have been shortlisted for an initial interview.',
  },
  TECHNICAL_EXAM: {
    label: 'Technical assessment',
    detail: 'You have been invited to a practical or technical assessment.',
  },
  FINAL_INTERVIEW: {
    label: 'Final interview',
    detail: 'You are through to the final interview with the hiring team.',
  },
  OFFER: {
    label: 'Offer extended',
    detail: 'We would like you to join us. Review the offer and let us know.',
  },
  HIRED: {
    label: 'Hired',
    detail: 'Welcome aboard! Check your email for your employee account and onboarding steps.',
  },
  REJECTED: {
    label: 'Not selected',
    detail: 'Thank you for your interest. We have decided to move forward with other candidates.',
  },
  WITHDRAWN: {
    label: 'Withdrawn',
    detail: 'This application is closed.',
  },
};

export const OFFER_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const JOB_STATUSES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_SETUPS = ['On-site', 'Hybrid', 'Remote'] as const;
export type WorkSetup = (typeof WORK_SETUPS)[number];

export interface ScreeningQuestion {
  id: string;
  prompt: string;
  required: boolean;
}

export interface ScreeningAnswer {
  question_id: string;
  answer: string;
}

// ---------- rules ----------

export function isClosed(status: ApplicationStatus): status is ClosedOutcome {
  return (CLOSED_OUTCOMES as readonly string[]).includes(status);
}

/** Finished: hired, rejected or withdrawn. */
export function isFinal(status: ApplicationStatus): boolean {
  return isClosed(status) || status === 'HIRED';
}

export function stageIndex(status: ApplicationStatus): number {
  return (PIPELINE_STAGES as readonly string[]).indexOf(status);
}

/** The next stage, or null at the end of the pipeline / for finished applications. */
export function nextStage(status: ApplicationStatus): PipelineStage | null {
  if (isFinal(status)) return null;
  return PIPELINE_STAGES[stageIndex(status) + 1] ?? null;
}

/**
 * Moves HR can make with the generic "move stage" action:
 * - forward to any later stage up to FINAL_INTERVIEW (stages may be skipped);
 * - reject from any open stage.
 * OFFER is entered by extending an offer, HIRED by the hire action, and
 * WITHDRAWN by the applicant (or a declined offer).
 */
export function canMoveTo(from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (isFinal(from)) return false;
  if (to === 'REJECTED') return true;
  if (to === 'OFFER' || to === 'HIRED' || to === 'WITHDRAWN') return false;
  return stageIndex(to) > stageIndex(from);
}

/** An offer can be extended (or revised while still pending) from any interview stage. */
export function canExtendOffer(from: ApplicationStatus, offerStatus: OfferStatus | null): boolean {
  if (from === 'OFFER') return offerStatus === 'PENDING';
  return !isFinal(from) && stageIndex(from) >= stageIndex('SCREENING');
}

export function canHire(from: ApplicationStatus, offerStatus: OfferStatus | null): boolean {
  return from === 'OFFER' && offerStatus === 'ACCEPTED';
}

/** Applicants may withdraw anything that isn't finished. */
export function canWithdraw(from: ApplicationStatus): boolean {
  return !isFinal(from);
}
