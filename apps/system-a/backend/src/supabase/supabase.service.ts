import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { JobBoardDatabase } from '@bluetech/shared';

export type JobBoardDb = SupabaseClient<JobBoardDatabase>;

/**
 * Server-side Supabase client for the Job Board. Uses the service-role key,
 * which bypasses RLS, so it must never reach a frontend.
 */
@Injectable()
export class SupabaseService {
  readonly db: JobBoardDb;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL');
    const key = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
      throw new Error(
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see apps/system-a/backend/.env.example)',
      );
    }
    this.db = createClient<JobBoardDatabase>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
