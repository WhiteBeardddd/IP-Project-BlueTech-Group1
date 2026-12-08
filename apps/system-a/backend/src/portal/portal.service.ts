import { BadRequestException, Injectable } from '@nestjs/common';
import {
  HRMS_INTEGRATION_ROUTES,
  buildPath,
  type CompanyProfile,
  type HomeContent,
  type JobsPage,
  type Paginated,
  type PortalSettings,
  type PublicJob,
  type PublicJobDetail,
  type PublicJobQuery,
} from '@bluetech/shared';
import { HrmsClient, HrmsUnavailableException } from '../integration/hrms-client.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { UpdatePortalSettingsBody } from './portal.dto.js';

const FRESH_MS = 30_000;
/** How long a cached copy may still be served while the HRMS is down. */
const STALE_MS = 6 * 60 * 60 * 1000;

type CacheEntry<T> = { at: number; value: T };

/**
 * Public portal content. Jobs and company info come from the HRMS (the owner)
 * over the internal API, cached briefly; if the HRMS is down the last good copy
 * is served and flagged as stale, so the portal keeps working.
 */
@Injectable()
export class PortalService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();

  constructor(
    private readonly supabase: SupabaseService,
    private readonly hrms: HrmsClient,
  ) {}

  // ---------- jobs (from the HRMS) ----------

  async jobs(query: PublicJobQuery): Promise<JobsPage> {
    const key = `jobs:${JSON.stringify(query)}`;
    try {
      const page = await this.cached(key, () =>
        this.hrms.get<Paginated<PublicJob>>(HRMS_INTEGRATION_ROUTES.jobs, { ...query }),
      );
      return { ...page.value, stale: page.stale };
    } catch (err) {
      if (!(err instanceof HrmsUnavailableException)) throw err;
      return { data: [], total: 0, page: query.page ?? 1, pageSize: query.pageSize ?? 20, stale: true };
    }
  }

  async job(id: string): Promise<PublicJobDetail & { stale: boolean }> {
    const entry = await this.cached(`job:${id}`, () =>
      this.hrms.get<PublicJobDetail>(buildPath(HRMS_INTEGRATION_ROUTES.job, { id })),
    );
    return { ...entry.value, stale: entry.stale };
  }

  async company(): Promise<CompanyProfile | null> {
    try {
      return (await this.cached('company', () => this.hrms.get<CompanyProfile>(HRMS_INTEGRATION_ROUTES.company))).value;
    } catch (err) {
      if (err instanceof HrmsUnavailableException) return null;
      throw err;
    }
  }

  async home(): Promise<HomeContent> {
    const settings = await this.settings();
    const [company, latest] = await Promise.all([this.company(), this.jobs({ page: 1, pageSize: 6 })]);

    let featured: PublicJob[] = [];
    if (settings.featured_job_ids.length) {
      const picked = await Promise.all(
        settings.featured_job_ids.map((id) => this.job(id).then((j) => j as PublicJob).catch(() => null)),
      );
      featured = picked.filter((j): j is PublicJob => j !== null);
    }
    if (!featured.length) featured = latest.data.slice(0, 3);

    return { settings, company, featured, hrms_online: company !== null && !latest.stale };
  }

  /** Drop cached HRMS data (e.g. after an HRMS webhook says something changed). */
  invalidate(): void {
    this.cache.clear();
  }

  // ---------- portal settings (Job Board-owned) ----------

  async settings(): Promise<PortalSettings> {
    const res = await this.supabase.db.from('portal_settings').select('*').eq('id', 1).maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return (
      res.data ?? {
        id: 1,
        hero_title: 'Good work moves us forward.',
        hero_subtitle: 'Find a place where your work makes a difference.',
        announcement: null,
        featured_job_ids: [],
        updated_at: new Date().toISOString(),
      }
    );
  }

  async updateSettings(body: UpdatePortalSettingsBody): Promise<PortalSettings> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const patch = {
      ...body,
      ...(body.announcement !== undefined && { announcement: body.announcement?.trim() || null }),
      ...(body.featured_job_ids && { featured_job_ids: [...new Set(body.featured_job_ids)] }),
    };
    return unwrap(
      await this.supabase.db
        .from('portal_settings')
        .upsert({ id: 1, ...patch, updated_at: new Date().toISOString() })
        .select()
        .single(),
    );
  }

  // ---------- cache ----------

  private async cached<T>(key: string, load: () => Promise<T>): Promise<{ value: T; stale: boolean }> {
    const hit = this.cache.get(key) as CacheEntry<T> | undefined;
    if (hit && Date.now() - hit.at < FRESH_MS) return { value: hit.value, stale: false };
    try {
      const value = await load();
      this.cache.set(key, { at: Date.now(), value });
      if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value!);
      return { value, stale: false };
    } catch (err) {
      if (err instanceof HrmsUnavailableException && hit && Date.now() - hit.at < STALE_MS) {
        return { value: hit.value, stale: true };
      }
      throw err;
    }
  }
}
