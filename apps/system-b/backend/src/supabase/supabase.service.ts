import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { HRMS_DB_SCHEMA, type Database } from '@bluetech/shared';

export type HrmsDb = SupabaseClient<Database, typeof HRMS_DB_SCHEMA>;

/**
 * Server-side Supabase client, pinned to the `hrms` schema: this backend never
 * reads the Job Board's tables (it talks to the Job Board over HTTP instead).
 * Uses the service-role key, which bypasses RLS, so it must never reach a frontend.
 */
@Injectable()
export class SupabaseService {
  readonly db: HrmsDb;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL')?.replace(/\/+$/, '');
    const key = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
      throw new Error(
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see apps/system-b/backend/.env.example)',
      );
    }
    this.db = createClient<Database, typeof HRMS_DB_SCHEMA>(url, key, {
      db: { schema: HRMS_DB_SCHEMA },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
