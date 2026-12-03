import { BadRequestException, Injectable } from '@nestjs/common';
import type { AttendanceWithEmployee, Paginated } from '@bluetech/shared';
import { assertDeleted } from '../common/delete.js';
import { pageRange, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { unwrap } from '../supabase/supabase-error.js';
import type {
  AttendanceQueryDto,
  CreateAttendanceBody,
  UpdateAttendanceBody,
} from './attendance.dto.js';

const NOT_FOUND = 'Attendance record not found';
/** Embeds an EmployeeSummary on each row. */
const WITH_EMPLOYEE =
  '*, employee:employees(id, employee_id, full_name, position, department)' as const;

@Injectable()
export class AttendanceService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findAll(query: AttendanceQueryDto): Promise<Paginated<AttendanceWithEmployee>> {
    const range = pageRange(query);
    let q = this.db
      .from('attendance')
      .select(WITH_EMPLOYEE, { count: 'exact' })
      .order('date', { ascending: false })
      .order('time_in', { ascending: true, nullsFirst: false })
      .range(range.from, range.to);
    if (query.employee_id) q = q.eq('employee_id', query.employee_id);
    if (query.status) q = q.eq('status', query.status);
    if (query.from) q = q.gte('date', query.from);
    if (query.to) q = q.lte('date', query.to);
    return toPaginated(await q, range) as Paginated<AttendanceWithEmployee>;
  }

  async findOne(id: string): Promise<AttendanceWithEmployee> {
    const row = unwrap(
      await this.db.from('attendance').select(WITH_EMPLOYEE).eq('id', id).single(),
      NOT_FOUND,
    );
    return row as AttendanceWithEmployee;
  }

  /** 409 if the employee already has a record for that date. */
  async create(body: CreateAttendanceBody): Promise<AttendanceWithEmployee> {
    const row = unwrap(
      await this.db.from('attendance').insert(body).select(WITH_EMPLOYEE).single(),
    );
    return row as AttendanceWithEmployee;
  }

  async update(id: string, body: UpdateAttendanceBody): Promise<AttendanceWithEmployee> {
    if (Object.keys(body).length === 0) throw new BadRequestException('Nothing to update');
    const row = unwrap(
      await this.db.from('attendance').update(body).eq('id', id).select(WITH_EMPLOYEE).single(),
      NOT_FOUND,
    );
    return row as AttendanceWithEmployee;
  }

  async remove(id: string): Promise<void> {
    assertDeleted(await this.db.from('attendance').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
