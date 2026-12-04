import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CompanySettings, Department, IntegrationHealth } from '@bluetech/shared';
import { ActivityService } from '../activity/activity.service.js';
import { assertDeleted } from '../common/delete.js';
import { MailService } from '../mail/mail.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type {
  CreateDepartmentBody,
  UpdateCompanySettingsBody,
  UpdateDepartmentBody,
} from './settings.dto.js';

const DEPARTMENT_NOT_FOUND = 'Department not found';

/** System configuration owned by the HRMS Admin. */
@Injectable()
export class SettingsService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly activity: ActivityService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  async company(): Promise<CompanySettings> {
    const res = await this.db.from('company_settings').select('*').eq('id', 1).maybeSingle();
    if (res.error) throw toHttpException(res.error);
    // The row is seeded by SQL; fall back to defaults if someone deleted it.
    return (
      res.data ?? {
        id: 1,
        company_name: 'BlueTech',
        tagline: 'Good work moves us forward.',
        about: null,
        hr_contact_email: null,
        probation_months: 6,
        updated_at: new Date().toISOString(),
      }
    );
  }

  async updateCompany(body: UpdateCompanySettingsBody, actor: string): Promise<CompanySettings> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const saved = unwrap(
      await this.db
        .from('company_settings')
        .upsert({ id: 1, ...body, updated_at: new Date().toISOString() })
        .select()
        .single(),
    );
    await this.activity.log('settings.updated', 'Company settings were updated', { actor });
    return saved;
  }

  async departments(activeOnly = false): Promise<Department[]> {
    let q = this.db.from('departments').select('*').order('name');
    if (activeOnly) q = q.eq('is_active', true);
    const res = await q;
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  async createDepartment(body: CreateDepartmentBody, actor: string): Promise<Department> {
    const created = unwrap(
      await this.db
        .from('departments')
        .insert({ name: body.name.trim(), description: body.description ?? null })
        .select()
        .single(),
    );
    await this.activity.log('department.created', `Department "${created.name}" was added`, {
      actor,
      entityId: created.id,
    });
    return created;
  }

  async updateDepartment(id: string, body: UpdateDepartmentBody, actor: string): Promise<Department> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const before = unwrap(
      await this.db.from('departments').select('*').eq('id', id).single(),
      DEPARTMENT_NOT_FOUND,
    );
    const patch = body.name ? { ...body, name: body.name.trim() } : body;
    const updated = unwrap(
      await this.db.from('departments').update(patch).eq('id', id).select().single(),
      DEPARTMENT_NOT_FOUND,
    );
    // Keep existing records consistent when a department is renamed.
    if (body.name && body.name.trim() !== before.name) {
      await this.db.from('employees').update({ department: updated.name }).eq('department', before.name);
      await this.db.from('jobs').update({ department: updated.name }).eq('department', before.name);
    }
    await this.activity.log('department.updated', `Department "${updated.name}" was updated`, {
      actor,
      entityId: id,
    });
    return updated;
  }

  async removeDepartment(id: string, actor: string): Promise<void> {
    const dept = unwrap(
      await this.db.from('departments').select('*').eq('id', id).single(),
      DEPARTMENT_NOT_FOUND,
    );
    const [employees, jobs] = await Promise.all([
      this.db.from('employees').select('id', { count: 'exact', head: true }).eq('department', dept.name),
      this.db.from('jobs').select('id', { count: 'exact', head: true }).eq('department', dept.name),
    ]);
    if ((employees.count ?? 0) > 0 || (jobs.count ?? 0) > 0) {
      throw new ConflictException(
        `"${dept.name}" still has ${employees.count ?? 0} employee(s) and ${jobs.count ?? 0} job(s); deactivate it instead`,
      );
    }
    assertDeleted(await this.db.from('departments').delete().eq('id', id).select('id'), DEPARTMENT_NOT_FOUND);
    await this.activity.log('department.deleted', `Department "${dept.name}" was removed`, { actor });
  }

  async integrationHealth(): Promise<IntegrationHealth> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [pending, failed, sent, recent] = await Promise.all([
      this.db.from('outbox').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      this.db.from('outbox').select('id', { count: 'exact', head: true }).eq('status', 'FAILED'),
      this.db
        .from('outbox')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'SENT')
        .gte('sent_at', since),
      this.db.from('outbox').select('*').order('created_at', { ascending: false }).limit(25),
    ]);
    if (recent.error) throw toHttpException(recent.error);
    return {
      job_board_url: this.config.get<string>('JOB_BOARD_API_URL') ?? null,
      outbox: { pending: pending.count ?? 0, failed: failed.count ?? 0, sent_last_24h: sent.count ?? 0 },
      recent: recent.data,
      brevo_configured: this.mail.configured,
    };
  }
}
