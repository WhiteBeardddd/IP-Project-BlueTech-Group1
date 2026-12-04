import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { JOB_BOARD_DB_SCHEMA, type JobBoardDatabase } from '@bluetech/shared';

export type JobBoardDb = SupabaseClient<JobBoardDatabase, typeof JOB_BOARD_DB_SCHEMA>;

/**
 * Server-side Supabase client, pinned to the `job_board` schema. Jobs and the
 * real application records belong to the HRMS and are reached over its API.
 * Uses the service-role key (bypasses RLS): backend only.
 */
@Injectable()
export class SupabaseService {
  readonly db: JobBoardDb;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL')?.replace(/\/+$/, '');
    const key = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
      throw new Error(
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see apps/system-a/backend/.env.example)',
      );
    }
    this.db = createClient<JobBoardDatabase, typeof JOB_BOARD_DB_SCHEMA>(url, key, {
      db: { schema: JOB_BOARD_DB_SCHEMA },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
