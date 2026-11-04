"use client";

import type { AttendanceWithEmployee, Candidate, Employee, Paginated, Payslip } from "@bluetech/shared";
import { ATTENDANCE_STATUSES, HRMS_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { AttendanceBadge, LoadState, PageHeader } from "@/components/ui";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

interface Summary {
  employees: number;
  active: number;
  pending: Paginated<Candidate>;
  today: AttendanceWithEmployee[];
  lastPayroll: Payslip | null;
}

export default function DashboardPage() {
  return (
    <RequireAuth permission="viewHrRecords">
      <Dashboard />
    </RequireAuth>
  );
}

function Dashboard() {
  const { request, session } = useAuth();
  const today = todayISO();
  const summary = useResource<Summary>(async () => {
    const [all, regular, probationary, pending, attendance, payroll] = await Promise.all([
      request<Paginated<Employee>>(HRMS_ROUTES.employees, { query: { pageSize: 1 } }),
      request<Paginated<Employee>>(HRMS_ROUTES.employees, { query: { pageSize: 1, employment_status: "Regular" } }),
      request<Paginated<Employee>>(HRMS_ROUTES.employees, { query: { pageSize: 1, employment_status: "Probationary" } }),
      request<Paginated<Candidate>>(HRMS_ROUTES.candidates, { query: { status: "Pending Review", pageSize: 5 } }),
      request<Paginated<AttendanceWithEmployee>>(HRMS_ROUTES.attendance, { query: { from: today, to: today, pageSize: 100 } }),
      request<Paginated<Payslip>>(HRMS_ROUTES.payroll, { query: { pageSize: 1 } }),
    ]);
    return {
      employees: all.total,
      active: regular.total + probationary.total,
      pending,
      today: attendance.data,
      lastPayroll: payroll.data[0] ?? null,
    };
  }, [today]);

  const s = summary.data;
  const counts = Object.fromEntries(ATTENDANCE_STATUSES.map((st) => [st, s?.today.filter((a) => a.status === st).length ?? 0]));

  return (
    <>
      <PageHeader title={`Good ${greeting()}${session?.employee ? `, ${session.employee.full_name.split(" ")[0]}` : ""}`} subtitle={formatDate(today)} />
      <LoadState loading={summary.loading && !s} error={summary.error} onRetry={summary.reload} />
      {s && (
        <>
          <div className="stats">
            <Link className="stat" href="/employees"><span>Employees</span><strong>{s.employees}</strong><small>{s.active} regular or probationary</small></Link>
            <Link className={`stat${s.pending.total ? " stat-attention" : ""}`} href="/candidates"><span>Candidates to review</span><strong>{s.pending.total}</strong><small>Recommended by the Job Board</small></Link>
            <Link className="stat" href="/attendance"><span>Checked in today</span><strong>{counts.Present + counts.Late}</strong><small>{counts.Late} late · {counts.Absent} absent · {counts["On Leave"]} on leave</small></Link>
            <Link className="stat" href="/payroll"><span>Last payroll</span><strong>{s.lastPayroll ? formatDate(s.lastPayroll.payroll_date) : "—"}</strong><small>{s.lastPayroll ? "Most recent pay date" : "No payroll run yet"}</small></Link>
          </div>

          <div className="two-col">
            <section className="card">
              <div className="card-head"><h2>Waiting for review</h2><Link className="link" href="/candidates">All candidates →</Link></div>
              {s.pending.data.length === 0 ? <p className="muted">No candidates waiting. New hires from the Job Board appear here.</p> : (
                <ul className="list">
                  {s.pending.data.map((c) => (
                    <li key={c.id}><Link href={`/candidates?open=${c.id}`}><strong>{c.full_name}</strong><span className="muted">{c.position} · {c.department}</span></Link><span className="muted">{formatDate(c.recommended_at)}</span></li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card">
              <div className="card-head"><h2>Today’s attendance</h2><Link className="link" href="/attendance">Open →</Link></div>
              {s.today.length === 0 ? <p className="muted">Nothing recorded yet today.</p> : (
                <ul className="list">
                  {s.today.slice(0, 6).map((a) => (
                    <li key={a.id}><span><strong>{a.employee.full_name}</strong><span className="muted">{a.employee.employee_id}</span></span><AttendanceBadge status={a.status} /></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}
