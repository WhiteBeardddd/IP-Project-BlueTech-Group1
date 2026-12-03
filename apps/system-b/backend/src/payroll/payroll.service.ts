import { BadRequestException, Injectable } from '@nestjs/common';
import {
  EMPLOYMENT_STATUSES,
  type GeneratePayrollRunResponse,
  type Paginated,
  type PayrollInsert,
  type Payslip,
} from '@bluetech/shared';
import { assertDeleted } from '../common/delete.js';
import { pageRange, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type {
  CreatePayrollBody,
  GeneratePayrollRunBody,
  PayrollQueryDto,
  UpdatePayrollBody,
} from './payroll.dto.js';

const NOT_FOUND = 'Payroll record not found';
const WITH_EMPLOYEE =
  '*, employee:employees(id, employee_id, full_name, position, department)' as const;
/** Employees who are still paid: everyone except Resigned/Terminated. */
const PAYABLE_STATUSES = EMPLOYMENT_STATUSES.filter(
  (s) => s !== 'Resigned' && s !== 'Terminated',
);

/**
 * Payroll rows are snapshots: amounts are copied from `salaries` when the row is
 * created, so later salary changes don't rewrite past payslips.
 */
@Injectable()
export class PayrollService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findAll(query: PayrollQueryDto): Promise<Paginated<Payslip>> {
    const range = pageRange(query);
    let q = this.db
      .from('payroll')
      .select(WITH_EMPLOYEE, { count: 'exact' })
      .order('payroll_date', { ascending: false })
      .range(range.from, range.to);
    if (query.employee_id) q = q.eq('employee_id', query.employee_id);
    if (query.from) q = q.gte('payroll_date', query.from);
    if (query.to) q = q.lte('payroll_date', query.to);
    return toPaginated(await q, range) as Paginated<Payslip>;
  }

  async findOne(id: string): Promise<Payslip> {
    const row = unwrap(
      await this.db.from('payroll').select(WITH_EMPLOYEE).eq('id', id).single(),
      NOT_FOUND,
    );
    return row as Payslip;
  }

  /** Amounts left out of the body are copied from the employee's salary record. */
  async create(body: CreatePayrollBody): Promise<Payslip> {
    let { basic_salary, allowance, deductions } = body;
    if (basic_salary === undefined || allowance === undefined || deductions === undefined) {
      const salary = await this.db
        .from('salaries')
        .select('basic_salary, allowance, deductions')
        .eq('employee_id', body.employee_id)
        .maybeSingle();
      if (salary.error) throw toHttpException(salary.error);
      if (!salary.data && basic_salary === undefined) {
        throw new BadRequestException(
          'Employee has no salary record; provide basic_salary explicitly',
        );
      }
      basic_salary ??= salary.data?.basic_salary;
      allowance ??= salary.data?.allowance ?? 0;
      deductions ??= salary.data?.deductions ?? 0;
    }

    const row = unwrap(
      await this.db
        .from('payroll')
        .insert({
          employee_id: body.employee_id,
          payroll_date: body.payroll_date,
          basic_salary: basic_salary!,
          allowance,
          deductions,
        })
        .select(WITH_EMPLOYEE)
        .single(),
    );
    return row as Payslip;
  }

  /** Generates one payroll row per payable employee from their salary record. */
  async run(body: GeneratePayrollRunBody): Promise<GeneratePayrollRunResponse> {
    let employeesQuery = this.db
      .from('employees')
      .select('id, salary:salaries(basic_salary, allowance, deductions)');
    employeesQuery = body.employee_ids
      ? employeesQuery.in('id', body.employee_ids)
      : employeesQuery.in('employment_status', PAYABLE_STATUSES);
    const employees = unwrap(await employeesQuery);

    const skipped: GeneratePayrollRunResponse['skipped'] = [];
    const rows: PayrollInsert[] = [];
    for (const employee of employees) {
      const salary = employee.salary;
      if (!salary) {
        skipped.push({ employee_id: employee.id, reason: 'no_salary_record' });
        continue;
      }
      rows.push({
        employee_id: employee.id,
        payroll_date: body.payroll_date,
        basic_salary: salary.basic_salary,
        allowance: salary.allowance,
        deductions: salary.deductions,
      });
    }

    if (rows.length === 0) return { payroll_date: body.payroll_date, created: [], skipped };

    // Existing (employee_id, payroll_date) rows are left untouched and not returned.
    const created = unwrap(
      await this.db
        .from('payroll')
        .upsert(rows, { onConflict: 'employee_id,payroll_date', ignoreDuplicates: true })
        .select(),
    );
    const createdIds = new Set(created.map((p) => p.employee_id));
    for (const row of rows) {
      if (!createdIds.has(row.employee_id)) {
        skipped.push({ employee_id: row.employee_id, reason: 'already_generated' });
      }
    }
    return { payroll_date: body.payroll_date, created, skipped };
  }

  async update(id: string, body: UpdatePayrollBody): Promise<Payslip> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const row = unwrap(
      await this.db.from('payroll').update(body).eq('id', id).select(WITH_EMPLOYEE).single(),
      NOT_FOUND,
    );
    return row as Payslip;
  }

  async remove(id: string): Promise<void> {
    assertDeleted(await this.db.from('payroll').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
