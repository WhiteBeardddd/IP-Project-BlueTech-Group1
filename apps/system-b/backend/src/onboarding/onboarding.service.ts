import { BadRequestException, Injectable } from '@nestjs/common';
import {
  DEFAULT_ONBOARDING_TASKS,
  type OnboardingOverviewRow,
  type OnboardingTask,
} from '@bluetech/shared';
import { ActivityService } from '../activity/activity.service.js';
import { assertDeleted } from '../common/delete.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { CreateOnboardingTaskBody, UpdateOnboardingTaskBody } from './onboarding.dto.js';

const NOT_FOUND = 'Onboarding task not found';

/** New-hire checklist: documents, government IDs, equipment, accounts, orientation. */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly activity: ActivityService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  /** Creates the default checklist for a new hire. Due dates count from the start date. */
  async createDefaults(employeeId: string, startDate: string): Promise<OnboardingTask[]> {
    const start = new Date(`${startDate}T00:00:00Z`);
    const rows = DEFAULT_ONBOARDING_TASKS.map((t, i) => {
      const due = new Date(start);
      due.setUTCDate(due.getUTCDate() + t.due_in_days);
      return {
        employee_id: employeeId,
        title: t.title,
        category: t.category,
        sort_order: i,
        due_date: due.toISOString().slice(0, 10),
      };
    });
    const res = await this.db.from('onboarding_tasks').insert(rows).select('*');
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  /** Every employee who has a checklist, with progress. Unfinished ones first. */
  async overview(): Promise<OnboardingOverviewRow[]> {
    const res = await this.db
      .from('onboarding_tasks')
      .select(
        'employee_id, done_at, due_date, employee:employees!inner(id, employee_id, full_name, position, department, date_hired)',
      );
    if (res.error) throw toHttpException(res.error);

    type Row = {
      employee_id: string;
      done_at: string | null;
      due_date: string | null;
      employee: OnboardingOverviewRow['employee'];
    };
    const byEmployee = new Map<string, OnboardingOverviewRow>();
    for (const r of res.data as unknown as Row[]) {
      const entry =
        byEmployee.get(r.employee_id) ?? { employee: r.employee, total: 0, done: 0, next_due: null };
      entry.total++;
      if (r.done_at) entry.done++;
      else if (r.due_date && (!entry.next_due || r.due_date < entry.next_due)) entry.next_due = r.due_date;
      byEmployee.set(r.employee_id, entry);
    }
    return [...byEmployee.values()].sort((a, b) => {
      const aDone = a.done === a.total ? 1 : 0;
      const bDone = b.done === b.total ? 1 : 0;
      return aDone - bDone || b.employee.date_hired.localeCompare(a.employee.date_hired);
    });
  }

  async forEmployee(employeeId: string): Promise<OnboardingTask[]> {
    const res = await this.db
      .from('onboarding_tasks')
      .select('*')
      .eq('employee_id', employeeId)
      .order('sort_order')
      .order('created_at');
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  async progress(employeeId: string): Promise<{ total: number; done: number }> {
    const tasks = await this.forEmployee(employeeId);
    return { total: tasks.length, done: tasks.filter((t) => t.done_at).length };
  }

  async create(employeeId: string, body: CreateOnboardingTaskBody): Promise<OnboardingTask> {
    const last = await this.forEmployee(employeeId);
    return unwrap(
      await this.db
        .from('onboarding_tasks')
        .insert({
          employee_id: employeeId,
          title: body.title.trim(),
          category: body.category,
          due_date: body.due_date ?? null,
          sort_order: (last.at(-1)?.sort_order ?? -1) + 1,
        })
        .select()
        .single(),
    );
  }

  async update(
    id: string,
    body: UpdateOnboardingTaskBody,
    actor: { id: string; email: string },
  ): Promise<OnboardingTask> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const patch: Partial<OnboardingTask> = {};
    if (body.title !== undefined) patch.title = body.title.trim();
    if (body.due_date !== undefined) patch.due_date = body.due_date;
    if (body.done !== undefined) {
      patch.done_at = body.done ? new Date().toISOString() : null;
      patch.done_by = body.done ? actor.id : null;
    }
    const task = unwrap(
      await this.db.from('onboarding_tasks').update(patch).eq('id', id).select().single(),
      NOT_FOUND,
    );
    if (body.done) {
      const { total, done } = await this.progress(task.employee_id);
      if (total > 0 && done === total) {
        await this.activity.log('onboarding.completed', 'An employee finished onboarding', {
          actor: actor.email,
          entityId: task.employee_id,
        });
      }
    }
    return task;
  }

  async remove(id: string): Promise<void> {
    assertDeleted(await this.db.from('onboarding_tasks').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
