import { BadRequestException, Injectable } from '@nestjs/common';
import type { Employee, EmployeeDetail, EmployeeSummary, Paginated } from '@bluetech/shared';
import { assertDeleted } from '../common/delete.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { CreateEmployeeBody, EmployeeQueryDto, UpdateEmployeeBody } from './employees.dto.js';

const NOT_FOUND = 'Employee not found';

@Injectable()
export class EmployeesService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findAll(query: EmployeeQueryDto): Promise<Paginated<Employee>> {
    const range = pageRange(query);
    let q = this.db
      .from('employees')
      .select('*', { count: 'exact' })
      .order('employee_id', { ascending: true })
      .range(range.from, range.to);

    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,employee_id.ilike.%${search}%`,
      );
    }
    if (query.department) q = q.eq('department', query.department);
    if (query.employment_status) q = q.eq('employment_status', query.employment_status);

    return toPaginated(await q, range);
  }

  /** Profile, current salary and onboarding progress, for the employee drawer. */
  async findOne(id: string): Promise<EmployeeDetail> {
    const row = unwrap(
      await this.db.from('employees').select('*, salary:salaries(*)').eq('id', id).single(),
      NOT_FOUND,
    );
    const tasks = await this.db.from('onboarding_tasks').select('done_at').eq('employee_id', id);
    if (tasks.error) throw toHttpException(tasks.error);
    return {
      ...(row as Omit<EmployeeDetail, 'onboarding'>),
      onboarding: { total: tasks.data.length, done: tasks.data.filter((t) => t.done_at).length },
    };
  }

  /** The employee record linked to a user account (matched on email), if any. */
  async findSummaryByEmail(email: string): Promise<EmployeeSummary | null> {
    const res = await this.db
      .from('employees')
      .select('id, employee_id, full_name, position, department')
      .eq('email', email.toLowerCase())
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  /** Throws 404 unless the employee exists. */
  async assertExists(id: string): Promise<void> {
    unwrap(await this.db.from('employees').select('id').eq('id', id).single(), NOT_FOUND);
  }

  async create(body: CreateEmployeeBody): Promise<Employee> {
    return unwrap(
      await this.db
        .from('employees')
        .insert({ ...body, email: body.email.toLowerCase() })
        .select()
        .single(),
    );
  }

  async update(id: string, body: UpdateEmployeeBody): Promise<Employee> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const patch = body.email ? { ...body, email: body.email.toLowerCase() } : body;
    return unwrap(
      await this.db.from('employees').update(patch).eq('id', id).select().single(),
      NOT_FOUND,
    );
  }

  /** Cascades to the employee's salary, attendance and payroll rows. */
  async remove(id: string): Promise<void> {
    assertDeleted(await this.db.from('employees').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
