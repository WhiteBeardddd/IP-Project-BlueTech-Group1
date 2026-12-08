"use client";

import type {
  ActivityEntry,
  AttendanceTrendPoint,
  DashboardStats,
  DepartmentBreakdown,
  PayrollTrendPoint,
  PublicHoliday,
  TodaySnapshot,
} from "@bluetech/shared";
import { APPLICATION_STATUS_LABELS, HRMS_ROUTES, PIPELINE_STAGES } from "@bluetech/shared";
import Link from "next/link";
import { BarList, ColumnChart, type Series } from "@/components/charts";
import { LoadState, PageHeader } from "@/components/ui";
import { RequireAuth, useAuth } from "@/lib/auth";
import { compactMoney, formatDate, formatMonth, money, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

const ATTENDANCE_SERIES: Series[] = [
  { key: "present", label: "Present", color: "var(--series-1)" },
  { key: "late", label: "Late", color: "var(--series-2)" },
  { key: "on_leave", label: "On leave", color: "var(--series-3)" },
  { key: "absent", label: "Absent", color: "var(--series-4)" },
];
const PAYROLL_SERIES: Series[] = [{ key: "total", label: "Net payroll", color: "var(--series-1)" }];

export default function DashboardPage() {
  return (
    <RequireAuth permission="viewDashboard">
      <Dashboard />
    </RequireAuth>
  );
}

interface Overview {
  stats: DashboardStats;
  today: TodaySnapshot;
  holidays: PublicHoliday[];
  activity: ActivityEntry[];
}

function Dashboard() {
  const { request, session, can } = useAuth();
  const hr = can("viewHrRecords");

  const overview = useResource<Overview>(async () => {
    const [stats, today, holidays, activity] = await Promise.all([
      request<DashboardStats>(HRMS_ROUTES.dashboard.stats),
      request<TodaySnapshot>(HRMS_ROUTES.dashboard.today),
      // External API (Nager.Date). The HRMS caches it; an outage just hides the card.
      request<PublicHoliday[]>(HRMS_ROUTES.dashboard.holidays, { query: { limit: 5 } }).catch(() => []),
      request<ActivityEntry[]>(HRMS_ROUTES.dashboard.activity, { query: { limit: 8 } }),
    ]);
    return { stats, today, holidays, activity };
  }, []);
  const trends = useResource(async () => {
    if (!hr) return null;
    const [attendance, payroll, departments] = await Promise.all([
      request<AttendanceTrendPoint[]>(HRMS_ROUTES.dashboard.attendanceTrend, { query: { days: 30 } }),
      request<PayrollTrendPoint[]>(HRMS_ROUTES.dashboard.payrollTrend, { query: { months: 6 } }),
      request<DepartmentBreakdown[]>(HRMS_ROUTES.dashboard.departments),
    ]);
    return { attendance, payroll, departments };
  }, [hr]);

  const o = overview.data;
  const first = (session?.user.full_name ?? session?.employee?.full_name ?? "").split(" ")[0];

  return (
    <>
      <PageHeader title={`Good ${greeting()}${first ? `, ${first}` : ""}`} subtitle={o ? todayLine(o.today) : undefined}>
        {can("manageJobs") && <Link className="btn" href="/jobs?new=1">New job posting</Link>}
        {can("manageApplicants") && <Link className="btn btn-primary" href="/applicants">Review applicants</Link>}
      </PageHeader>
      <LoadState loading={overview.loading && !o} error={overview.error} onRetry={overview.reload} />

      {o && (
        <>
          <div className="stats">
            {hr ? (
              <Link className="stat" href="/employees"><span>Employees</span><strong>{o.stats.employees.total}</strong><small>{o.stats.employees.probationary} on probation</small></Link>
            ) : (
              <Link className="stat" href="/jobs"><span>Open jobs</span><strong>{o.stats.recruitment.open_jobs}</strong><small>Live on the Job Board</small></Link>
            )}
            <Link className="stat" href="/applicants"><span>Active applicants</span><strong>{o.stats.recruitment.active_applicants}</strong><small>{hr ? `${o.stats.recruitment.open_jobs} open jobs` : "In the pipeline"}</small></Link>
            <Link className={`stat${o.stats.recruitment.offers_pending ? " stat-attention" : ""}`} href="/applicants"><span>Offers awaiting reply</span><strong>{o.stats.recruitment.offers_pending}</strong><small>{o.stats.recruitment.hired_this_month} hired this month</small></Link>
            {hr ? (
              <Link className="stat" href="/payroll"><span>Monthly payroll</span><strong>{compactMoney(o.stats.payroll.monthly_total)}</strong><small>{o.stats.payroll.last_run_date ? `Last run ${formatDate(o.stats.payroll.last_run_date)}` : "No payroll run yet"}</small></Link>
            ) : (
              <Link className="stat" href="/onboarding"><span>Onboarding</span><strong>{o.stats.onboarding_in_progress}</strong><small>New hires with open tasks</small></Link>
            )}
          </div>

          {hr && (
            <section className="card today">
              <div className="card-head"><h2>Today</h2><Link className="link" href="/attendance">Attendance →</Link></div>
              <div className="today-row">
                <TodayCell label="Present" value={o.today.present} dot="var(--series-1)" />
                <TodayCell label="Late" value={o.today.late} dot="var(--series-2)" />
                <TodayCell label="On leave" value={o.today.on_leave} dot="var(--series-3)" />
                <TodayCell label="Absent" value={o.today.absent} dot="var(--series-4)" />
                <TodayCell label="Not recorded" value={o.today.not_recorded} />
              </div>
              {o.today.holiday && <p className="holiday-note">Today is <strong>{o.today.holiday.name}</strong> ({o.today.holiday.types.join(", ")} holiday).</p>}
            </section>
          )}

          {hr && trends.data && (
            <div className="two-col wide-left">
              <section className="card">
                <div className="card-head"><div><h2>Attendance, last 30 days</h2><p className="muted card-sub">Employees per day by status</p></div></div>
                <ColumnChart
                  data={trends.data.attendance}
                  series={ATTENDANCE_SERIES}
                  label={(p) => shortDay(p.date)}
                  longLabel={(p) => formatDate(p.date)}
                  value={(p, k) => p[k as keyof AttendanceTrendPoint] as number}
                  labelEvery={5}
                  caption="Daily attendance by status for the last 30 days"
                />
              </section>
              <section className="card">
                <div className="card-head"><div><h2>Payroll, last 6 months</h2><p className="muted card-sub">Net pay released per month</p></div></div>
                <ColumnChart
                  data={trends.data.payroll}
                  series={PAYROLL_SERIES}
                  label={(p) => formatMonth(p.month).split(" ")[0]}
                  longLabel={(p) => formatMonth(p.month)}
                  value={(p) => p.total}
                  format={money}
                  axisFormat={compactMoney}
                  caption="Net payroll per month for the last 6 months"
                />
              </section>
            </div>
          )}
          {hr && <LoadState loading={trends.loading && !trends.data} error={trends.error} onRetry={trends.reload} />}

          <div className="two-col">
            <section className="card">
              <div className="card-head"><div><h2>Recruitment pipeline</h2><p className="muted card-sub">Applicants at each stage now</p></div><Link className="link" href="/applicants">Board →</Link></div>
              <BarList
                data={o.stats.recruitment.by_stage.filter((s) => (PIPELINE_STAGES as readonly string[]).includes(s.status))}
                label={(s) => APPLICATION_STATUS_LABELS[s.status]}
                value={(s) => s.count}
                caption="Applicants per pipeline stage"
              />
            </section>
            {hr && trends.data ? (
              <section className="card">
                <div className="card-head"><div><h2>By department</h2><p className="muted card-sub">Headcount, with monthly payroll</p></div></div>
                <BarList
                  data={[...trends.data.departments].sort((a, b) => b.employees - a.employees)}
                  label={(d) => d.department}
                  value={(d) => d.employees}
                  detail={(d) => `· ${compactMoney(d.monthly_payroll)}`}
                  caption="Employees per department"
                />
              </section>
            ) : (
              <ActivityCard activity={o.activity} />
            )}
          </div>

          <div className="two-col">
            <section className="card">
              <div className="card-head"><div><h2>Upcoming holidays</h2><p className="muted card-sub">Philippine public holidays, from Nager.Date</p></div></div>
              {o.holidays.length === 0 ? <p className="muted">Holiday calendar unavailable right now.</p> : (
                <ul className="list">
                  {o.holidays.map((h) => (
                    <li key={h.date + h.name}><span><strong>{h.name}</strong><span className="muted">{h.local_name !== h.name ? h.local_name : h.types.join(", ")}</span></span><span className="muted">{formatDate(h.date)}</span></li>
                  ))}
                </ul>
              )}
            </section>
            {hr && <ActivityCard activity={o.activity} />}
          </div>
        </>
      )}
    </>
  );
}

function ActivityCard({ activity }: { activity: ActivityEntry[] }) {
  return (
    <section className="card">
      <div className="card-head"><h2>Recent activity</h2></div>
      {activity.length === 0 ? <p className="muted">Nothing yet.</p> : (
        <ul className="list activity">
          {activity.map((a) => (
            <li key={a.id}><span><strong>{a.summary}</strong><span className="muted">{a.actor_email ?? "System"}</span></span><span className="muted">{timeAgo(a.created_at)}</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TodayCell({ label, value, dot }: { label: string; value: number; dot?: string }) {
  return (
    <div className="today-cell">
      <span>{dot && <i style={{ background: dot }} aria-hidden="true" />}{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function todayLine(t: TodaySnapshot): string {
  return new Date(`${t.date}T00:00:00`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function shortDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}
