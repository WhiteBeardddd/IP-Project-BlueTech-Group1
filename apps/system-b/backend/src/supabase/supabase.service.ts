import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@bluetech/shared';

export type HrmsDb = SupabaseClient<Database>;

/**
 * Server-side Supabase client. Uses the service-role key, which bypasses RLS,
 * so it must never be exposed to a frontend.
 */
@Injectable()
export class SupabaseService {
  readonly db: HrmsDb;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL');
    const key = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
      throw new Error(
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see apps/system-b/backend/.env.example)',
      );
    }
    this.db = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
