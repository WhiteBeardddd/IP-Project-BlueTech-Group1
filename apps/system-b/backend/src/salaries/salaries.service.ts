import { BadRequestException, Injectable } from '@nestjs/common';
import type { Paginated, Salary, SalaryWithEmployee } from '@bluetech/shared';
import { assertDeleted } from '../common/delete.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { unwrap } from '../supabase/supabase-error.js';
import type { CreateSalaryBody, SalaryQuery, UpdateSalaryBody } from './salaries.dto.js';

const NOT_FOUND = 'Salary record not found';

/**
 * One current salary row per employee (`salaries.employee_id` is unique).
 * `net_salary` is a generated column, so it is never written from here.
 */
@Injectable()
export class SalariesService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  /** Salary rows joined to their employee (salaries page). */
  async findAll(query: SalaryQuery): Promise<Paginated<SalaryWithEmployee>> {
    const range = pageRange(query);
    let q = this.db
      .from('salaries')
      .select(
        '*, employee:employees!inner(id, employee_id, full_name, position, department, employment_status)',
        { count: 'exact' },
      )
      .order('updated_at', { ascending: false })
      .range(range.from, range.to);
    if (query.employee_id) q = q.eq('employee_id', query.employee_id);
    if (query.department) q = q.eq('employee.department', query.department);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) q = q.or(`full_name.ilike.%${search}%,employee_id.ilike.%${search}%`, { referencedTable: 'employee' });
    return toPaginated(await q, range) as unknown as Paginated<SalaryWithEmployee>;
  }

  async findOne(id: string): Promise<Salary> {
    return unwrap(await this.db.from('salaries').select().eq('id', id).single(), NOT_FOUND);
  }

  async findByEmployee(employeeId: string): Promise<Salary> {
    return unwrap(
      await this.db.from('salaries').select().eq('employee_id', employeeId).single(),
      'This employee has no salary record yet',
    );
  }

  /** 409 if the employee already has a salary row; use update or PUT /employees/:id/salary. */
  async create(body: CreateSalaryBody): Promise<Salary> {
    return unwrap(await this.db.from('salaries').insert(body).select().single());
  }

  async upsertForEmployee(employeeId: string, body: UpdateSalaryBody): Promise<Salary> {
    return unwrap(
      await this.db
        .from('salaries')
        .upsert({ ...body, employee_id: employeeId }, { onConflict: 'employee_id' })
        .select()
        .single(),
    );
  }

  async update(id: string, body: UpdateSalaryBody): Promise<Salary> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    return unwrap(
      await this.db.from('salaries').update(body).eq('id', id).select().single(),
      NOT_FOUND,
    );
  }

  async remove(id: string): Promise<void> {
    assertDeleted(await this.db.from('salaries').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
