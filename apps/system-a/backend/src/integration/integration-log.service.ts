import { Injectable, Logger } from '@nestjs/common';
import type { IntegrationDirection, IntegrationLogEntry, IntegrationTarget, Paginated } from '@bluetech/shared';
import { pageRange, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';

export interface LogInput {
  direction: IntegrationDirection;
  target: IntegrationTarget;
  method: string;
  path: string;
  status_code?: number | null;
  ok: boolean;
  duration_ms?: number | null;
  error?: string | null;
}

/**
 * Records every cross-system call (HRMS REST calls, HRMS webhooks, Brevo emails)
 * for the portal admin's integration monitor. Logging never fails a request.
 */
@Injectable()
export class IntegrationLogService {
  private readonly logger = new Logger(IntegrationLogService.name);

  constructor(private readonly supabase: SupabaseService) {}

  record(entry: LogInput): void {
    void this.supabase.db
      .from('integration_log')
      .insert({ ...entry, error: entry.error?.slice(0, 1000) ?? null })
      .then(({ error }) => {
        if (error) this.logger.warn(`Could not write integration log: ${error.message}`);
      });
  }

  async list(query: {
    page?: number;
    pageSize?: number;
    direction?: IntegrationDirection;
    target?: IntegrationTarget;
    failed_only?: boolean;
  }): Promise<Paginated<IntegrationLogEntry>> {
    const range = pageRange(query);
    let q = this.supabase.db
      .from('integration_log')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    if (query.direction) q = q.eq('direction', query.direction);
    if (query.target) q = q.eq('target', query.target);
    if (query.failed_only) q = q.eq('ok', false);
    return toPaginated(await q, range);
  }
}
