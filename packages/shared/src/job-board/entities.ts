/** System A (Job Board) API models: what its backend returns to its frontend. */

import type { ISODateTime, Paginated, PaginationQuery, UUID } from '../common.js';
import type {
  ApplicantApplicationView,
  CompanyProfile,
  PublicJob,
} from '../integration/contract.js';
import type { ApplicationStatus } from '../recruitment/pipeline.js';
import type {
  AccountsRow,
  IntegrationLogRow,
  JbApplicationsRow,
  NotificationsRow,
  PortalSettingsRow,
  WebhookInboxRow,
} from './database.types.js';
import type { AccountStatus, JobBoardRole } from './enums.js';

/** An account as returned by the API — never the password hash. */
export type JobBoardAccount = Omit<AccountsRow, 'password'>;

export interface JobBoardLoginResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  account: JobBoardAccount;
}

/** Claims inside System A's access token. */
export interface JobBoardJwtPayload {
  sub: UUID;
  email: string;
  role: JobBoardRole;
}

/** Applicant's list entry (local mirror, refreshed by HRMS webhooks). */
export type MyApplication = Omit<JbApplicationsRow, 'applicant_id'>;

/** Application detail: live from the HRMS, or the mirror when the HRMS is unreachable. */
export interface MyApplicationDetail {
  id: UUID;
  live: ApplicantApplicationView | null;
  mirror: MyApplication;
  /** True when the HRMS could not be reached and only the mirror is shown. */
  stale: boolean;
}

export type ApplicantNotification = NotificationsRow;
export type PortalSettings = PortalSettingsRow;
export type IntegrationLogEntry = IntegrationLogRow;
export type WebhookInboxEntry = WebhookInboxRow;

/** A page of jobs fetched from the HRMS. `stale` = served from cache because the HRMS is down. */
export interface JobsPage extends Paginated<PublicJob> {
  stale: boolean;
}

export interface HomeContent {
  settings: PortalSettings;
  company: CompanyProfile | null;
  featured: PublicJob[];
  hrms_online: boolean;
}

export interface ApplicantSummary extends JobBoardAccount {
  application_count: number;
}

export interface PortalOverview {
  applicants: { total: number; active: number; suspended: number; new_7d: number };
  applications: { total: number; by_status: { status: ApplicationStatus; count: number }[] };
  integration: {
    hrms_online: boolean;
    hrms_latency_ms: number | null;
    calls_24h: number;
    failures_24h: number;
    avg_duration_ms: number | null;
    webhooks_24h: number;
    last_webhook_at: ISODateTime | null;
    emails_24h: number;
  };
}

// ---------- request bodies ----------
export interface RegisterApplicantDto {
  email: string;
  password: string;
  full_name: string;
  contact_number?: string | null;
}

export interface JobBoardLoginDto {
  email: string;
  password: string;
}

export interface UpdateProfileDto {
  full_name?: string;
  contact_number?: string | null;
  headline?: string | null;
  location?: string | null;
}

export interface DeleteApplicantAccountDto {
  password: string;
}

export interface ApplyDto {
  cover_letter?: string | null;
  contact_number?: string | null;
  /** JSON-encoded ScreeningAnswer[] (multipart field). */
  answers?: string;
}

export interface UpdatePortalSettingsDto {
  hero_title?: string;
  hero_subtitle?: string;
  announcement?: string | null;
  featured_job_ids?: UUID[];
}

export interface AccountQuery extends PaginationQuery {
  search?: string;
  status?: AccountStatus;
}

export interface IntegrationLogQuery extends PaginationQuery {
  direction?: 'OUTBOUND' | 'INBOUND';
  target?: 'HRMS' | 'BREVO' | 'GEMINI';
  failed_only?: boolean;
}
