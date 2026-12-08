import { ApiBearerAuth } from '@nestjs/swagger';
import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import {
  PIPELINE_STAGES,
  isFinal,
  type ActivityEntry,
  type ApplicationStatus,
  type AttendanceTrendPoint,
  type DashboardStats,
  type DepartmentBreakdown,
  type PayrollTrendPoint,
  type PublicHoliday,
  type TodaySnapshot,
} from '@bluetech/shared';
import { ActivityService } from '../activity/activity.service.js';
import { RequirePermission } from '../auth/auth.decorators.js';
import { HolidaysService, today } from '../holidays/holidays.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException } from '../supabase/supabase-error.js';

const INACTIVE = ['Resigned', 'Terminated'];

/** Analytics for the HR dashboard (headcount, attendance, payroll, recruitment). */
@Injectable()
export class DashboardService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly holidays: HolidaysService,
    private readonly activity: ActivityService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  async stats(): Promise<DashboardStats> {
    const day = today();
    const monthStart = `${day.slice(0, 7)}-01`;
    const [employees, salaries, onLeave, lastRun, jobs, apps, hires, onboarding] = await Promise.all([
      this.db.from('employees').select('id, employment_status'),
      this.db.from('salaries').select('employee_id, net_salary'),
      this.db.from('attendance').select('id', { count: 'exact', head: true }).eq('date', day).eq('status', 'On Leave'),
      this.db.from('payroll').select('payroll_date').order('payroll_date', { ascending: false }).limit(1),
      this.db.from('jobs').select('id', { count: 'exact', head: true }).eq('status', 'OPEN'),
      this.db.from('applications').select('status, offer_status'),
      this.db
        .from('application_events')
        .select('id', { count: 'exact', head: true })
        .eq('to_status', 'HIRED')
        .gte('created_at', monthStart),
      this.db.from('onboarding_tasks').select('employee_id, done_at'),
    ]);
    for (const r of [employees, salaries, lastRun, apps, onboarding]) if (r.error) throw toHttpException(r.error);

    const active = employees.data!.filter((e) => !INACTIVE.includes(e.employment_status));
    const activeIds = new Set(active.map((e) => e.id));
    const monthlyTotal = salaries.data!
      .filter((s) => activeIds.has(s.employee_id))
      .reduce((sum, s) => sum + Number(s.net_salary), 0);

    const lastRunDate = lastRun.data![0]?.payroll_date ?? null;
    let lastRunTotal = 0;
    if (lastRunDate) {
      const run = await this.db.from('payroll').select('net_salary').eq('payroll_date', lastRunDate);
      lastRunTotal = (run.data ?? []).reduce((sum, r) => sum + Number(r.net_salary), 0);
    }

    const open = apps.data!.filter((a) => !isFinal(a.status));
    const byStage = PIPELINE_STAGES.filter((s) => s !== 'HIRED').map((status) => ({
      status: status as ApplicationStatus,
      count: open.filter((a) => a.status === status).length,
    }));

    const progress = new Map<string, { total: number; done: number }>();
    for (const t of onboarding.data!) {
      const p = progress.get(t.employee_id) ?? { total: 0, done: 0 };
      p.total++;
      if (t.done_at) p.done++;
      progress.set(t.employee_id, p);
    }

    return {
      employees: {
        total: employees.data!.length,
        active: active.length,
        probationary: active.filter((e) => e.employment_status === 'Probationary').length,
        on_leave_today: onLeave.count ?? 0,
      },
      payroll: { monthly_total: round(monthlyTotal), last_run_date: lastRunDate, last_run_total: round(lastRunTotal) },
      recruitment: {
        open_jobs: jobs.count ?? 0,
        active_applicants: open.length,
        offers_pending: apps.data!.filter((a) => a.status === 'OFFER' && a.offer_status === 'PENDING').length,
        hired_this_month: hires.count ?? 0,
        by_stage: byStage,
      },
      onboarding_in_progress: [...progress.values()].filter((p) => p.done < p.total).length,
    };
  }

  async attendanceTrend(days = 30): Promise<AttendanceTrendPoint[]> {
    const end = today();
    const start = shiftDate(end, -(days - 1));
    const res = await this.db.from('attendance').select('date, status').gte('date', start).lte('date', end);
    if (res.error) throw toHttpException(res.error);
    const points = new Map<string, AttendanceTrendPoint>();
    for (let i = 0; i < days; i++) {
      const date = shiftDate(start, i);
      points.set(date, { date, present: 0, late: 0, absent: 0, on_leave: 0 });
    }
    for (const r of res.data) {
      const p = points.get(r.date);
      if (!p) continue;
      if (r.status === 'Present') p.present++;
      else if (r.status === 'Late') p.late++;
      else if (r.status === 'Absent') p.absent++;
      else p.on_leave++;
    }
    return [...points.values()];
  }

  async payrollTrend(months = 6): Promise<PayrollTrendPoint[]> {
    const now = today();
    const keys: string[] = [];
    const [y, m] = now.split('-').map(Number);
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1 - i, 1));
      keys.push(d.toISOString().slice(0, 7));
    }
    const res = await this.db.from('payroll').select('payroll_date, net_salary').gte('payroll_date', `${keys[0]}-01`);
    if (res.error) throw toHttpException(res.error);
    const totals = new Map(keys.map((k) => [k, 0]));
    for (const r of res.data) {
      const k = r.payroll_date.slice(0, 7);
      if (totals.has(k)) totals.set(k, totals.get(k)! + Number(r.net_salary));
    }
    return keys.map((month) => ({ month, total: round(totals.get(month)!) }));
  }

  async departments(): Promise<DepartmentBreakdown[]> {
    const res = await this.db
      .from('employees')
      .select('department, employment_status, salary:salaries(net_salary)');
    if (res.error) throw toHttpException(res.error);
    type Row = { department: string; employment_status: string; salary: { net_salary: number } | null };
    const map = new Map<string, DepartmentBreakdown>();
    for (const r of res.data as unknown as Row[]) {
      if (INACTIVE.includes(r.employment_status)) continue;
      const d = map.get(r.department) ?? { department: r.department, employees: 0, monthly_payroll: 0 };
      d.employees++;
      d.monthly_payroll += Number(r.salary?.net_salary ?? 0);
      map.set(r.department, d);
    }
    return [...map.values()]
      .map((d) => ({ ...d, monthly_payroll: round(d.monthly_payroll) }))
      .sort((a, b) => b.employees - a.employees);
  }

  async todaySnapshot(): Promise<TodaySnapshot> {
    const date = today();
    const [att, employees, holiday] = await Promise.all([
      this.db.from('attendance').select('status').eq('date', date),
      this.db.from('employees').select('id', { count: 'exact', head: true }).not('employment_status', 'in', `(${INACTIVE.join(',')})`),
      this.holidays.on(date),
    ]);
    if (att.error) throw toHttpException(att.error);
    const count = (s: string) => att.data.filter((r) => r.status === s).length;
    return {
      date,
      present: count('Present'),
      late: count('Late'),
      absent: count('Absent'),
      on_leave: count('On Leave'),
      not_recorded: Math.max((employees.count ?? 0) - att.data.length, 0),
      holiday,
    };
  }

  upcomingHolidays(limit: number): Promise<PublicHoliday[]> {
    return this.holidays.upcoming(today(), limit);
  }

  recentActivity(limit: number): Promise<ActivityEntry[]> {
    return this.activity.recent(limit);
  }
}

@ApiBearerAuth()
@Controller('dashboard')
@RequirePermission('viewDashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('stats')
  stats() {
    return this.dashboard.stats();
  }

  @Get('attendance-trend')
  attendanceTrend(@Query('days') days?: string) {
    return this.dashboard.attendanceTrend(clamp(days, 30, 7, 90));
  }

  @Get('payroll-trend')
  payrollTrend(@Query('months') months?: string) {
    return this.dashboard.payrollTrend(clamp(months, 6, 1, 24));
  }

  @Get('departments')
  departments() {
    return this.dashboard.departments();
  }

  @Get('today')
  today() {
    return this.dashboard.todaySnapshot();
  }

  @Get('holidays')
  holidays(@Query('limit') limit?: string) {
    return this.dashboard.upcomingHolidays(clamp(limit, 5, 1, 20));
  }

  @Get('activity')
  activity(@Query('limit') limit?: string) {
    return this.dashboard.recentActivity(clamp(limit, 15, 1, 50));
  }
}

@Module({ controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}

function clamp(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
