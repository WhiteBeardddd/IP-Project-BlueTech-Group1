import { Global, Injectable, Logger, Module } from '@nestjs/common';
import type { ActivityEntry } from '@bluetech/shared';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException } from '../supabase/supabase-error.js';

/** Audit trail behind the dashboard's "Recent activity" feed. Logging never fails a request. */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly supabase: SupabaseService) {}

  async log(
    action: string,
    summary: string,
    opts: { actor?: string | null; entityId?: string | null } = {},
  ): Promise<void> {
    const { error } = await this.supabase.db.from('activity_log').insert({
      action,
      summary,
      actor_email: opts.actor ?? null,
      entity_id: opts.entityId ?? null,
    });
    if (error) this.logger.warn(`Could not record activity "${action}": ${error.message}`);
  }

  async recent(limit = 15): Promise<ActivityEntry[]> {
    const res = await this.supabase.db
      .from('activity_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }
}

@Global()
@Module({ providers: [ActivityService], exports: [ActivityService] })
export class ActivityModule {}
