/**
 * Supabase `JobBoardDatabase` type for System A, for
 * `createClient<JobBoardDatabase, 'job_board'>(url, key, { db: { schema: 'job_board' } })`.
 * Mirrors packages/shared/sql/202_job_board_schema.sql.
 */

import type { ISODateTime, UUID } from '../common.js';
import type { ApplicationStatus } from '../recruitment/pipeline.js';
import type {
  AccountStatus,
  IntegrationDirection,
  IntegrationTarget,
  JobBoardRole,
} from './enums.js';

type InsertOf<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Omit<Row, Required>>;

type Table<Row, Insert, Rel extends unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Insert>;
  Relationships: Rel;
};

export type AccountsRow = {
  id: UUID;
  email: string;
  password: string;
  full_name: string;
  role: JobBoardRole;
  status: AccountStatus;
  contact_number: string | null;
  headline: string | null;
  location: string | null;
  created_at: ISODateTime;
  last_login_at: ISODateTime | null;
  archived_at: ISODateTime | null;
};
export type AccountsInsert = InsertOf<AccountsRow, 'email' | 'password' | 'full_name'>;

export type JbApplicationsRow = {
  id: UUID;
  applicant_id: UUID;
  hrms_application_id: UUID;
  job_id: UUID;
  job_title: string;
  department: string;
  reference_code: string;
  status: ApplicationStatus;
  next_step_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  last_synced_at: ISODateTime;
};
export type JbApplicationsInsert = InsertOf<
  JbApplicationsRow,
  'applicant_id' | 'hrms_application_id' | 'job_id' | 'job_title' | 'reference_code' | 'status'
>;

export type NotificationsRow = {
  id: UUID;
  applicant_id: UUID;
  application_id: UUID | null;
  title: string;
  body: string;
  read_at: ISODateTime | null;
  created_at: ISODateTime;
};

export type PortalSettingsRow = {
  id: number;
  hero_title: string;
  hero_subtitle: string;
  announcement: string | null;
  featured_job_ids: UUID[];
  updated_at: ISODateTime;
};

export type IntegrationLogRow = {
  id: UUID;
  direction: IntegrationDirection;
  target: IntegrationTarget;
  method: string;
  path: string;
  status_code: number | null;
  ok: boolean;
  duration_ms: number | null;
  error: string | null;
  created_at: ISODateTime;
};

export type WebhookInboxRow = {
  event_id: UUID;
  event_type: string;
  payload: unknown;
  received_at: ISODateTime;
  processed_at: ISODateTime | null;
  error: string | null;
};

export type JobBoardDatabase = {
  job_board: {
    Tables: {
      accounts: Table<AccountsRow, AccountsInsert>;
      applications: Table<
        JbApplicationsRow,
        JbApplicationsInsert,
        [
          {
            foreignKeyName: 'applications_applicant_id_fkey';
            columns: ['applicant_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
        ]
      >;
      notifications: Table<NotificationsRow, InsertOf<NotificationsRow, 'applicant_id' | 'title'>>;
      portal_settings: Table<PortalSettingsRow, Partial<PortalSettingsRow>>;
      integration_log: Table<
        IntegrationLogRow,
        InsertOf<IntegrationLogRow, 'direction' | 'target' | 'method' | 'path' | 'ok'>
      >;
      webhook_inbox: Table<WebhookInboxRow, InsertOf<WebhookInboxRow, 'event_id' | 'event_type' | 'payload'>>;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export const JOB_BOARD_DB_SCHEMA = 'job_board' as const;
