import { Injectable } from '@nestjs/common';
import { APPLICATION_STATUSES, type PortalOverview } from '@bluetech/shared';
import { HrmsClient } from '../integration/hrms-client.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException } from '../supabase/supabase-error.js';

/** Numbers for the portal admin's overview, including integration health. */
@Injectable()
export class AdminService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly hrms: HrmsClient,
  ) {}

  async overview(): Promise<PortalOverview> {
    const db = this.supabase.db;
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [accounts, apps, calls, lastWebhook, latency] = await Promise.all([
      db.from('accounts').select('status, created_at').eq('role', 'APPLICANT').is('archived_at', null),
      db.from('applications').select('status, accounts!inner(archived_at)').is('accounts.archived_at', null),
      db.from('integration_log').select('direction, target, ok, duration_ms').gte('created_at', since24h),
      db
        .from('integration_log')
        .select('created_at')
        .eq('direction', 'INBOUND')
        .eq('ok', true)
        .order('created_at', { ascending: false })
        .limit(1),
      this.hrms.ping(),
    ]);
    for (const r of [accounts, apps, calls, lastWebhook]) if (r.error) throw toHttpException(r.error);

    const outbound = calls.data!.filter((c) => c.direction === 'OUTBOUND' && c.target === 'HRMS');
    const durations = outbound.map((c) => c.duration_ms).filter((d): d is number => d !== null);

    return {
      applicants: {
        total: accounts.data!.length,
        active: accounts.data!.filter((a) => a.status === 'ACTIVE').length,
        suspended: accounts.data!.filter((a) => a.status === 'SUSPENDED').length,
        new_7d: accounts.data!.filter((a) => a.created_at >= since7d).length,
      },
      applications: {
        total: apps.data!.length,
        by_status: APPLICATION_STATUSES.map((status) => ({
          status,
          count: apps.data!.filter((a) => a.status === status).length,
        })),
      },
      integration: {
        hrms_online: latency !== null,
        hrms_latency_ms: latency,
        calls_24h: outbound.length,
        failures_24h: calls.data!.filter((c) => !c.ok).length,
        avg_duration_ms: durations.length
          ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
          : null,
        webhooks_24h: calls.data!.filter((c) => c.direction === 'INBOUND').length,
        last_webhook_at: lastWebhook.data![0]?.created_at ?? null,
        emails_24h: calls.data!.filter((c) => c.target === 'BREVO' && c.ok).length,
      },
    };
  }
}
