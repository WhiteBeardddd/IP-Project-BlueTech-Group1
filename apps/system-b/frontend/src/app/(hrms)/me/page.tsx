"use client";

import type { AttendanceWithEmployee, EmployeeDetail, OnboardingTask, Paginated, Payslip } from "@bluetech/shared";
import { HRMS_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import { AttendanceBadge, Drawer, EmploymentBadge, Facts, LoadState, PageHeader, Pager, PayslipView, Progress } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatTime, money } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function MePage() {
  const { request } = useAuth();
  const profile = useResource(() => request<EmployeeDetail>(HRMS_ROUTES.me.profile).catch((err) => {
    // 404 = this account isn't linked to an employee record; show a friendly message instead.
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }), []);
  const [tab, setTab] = useState<"attendance" | "payslips" | "onboarding">("attendance");

  if (profile.loading && profile.data === null && !profile.error) return <p className="muted">Loading…</p>;
  if (profile.error) return <LoadState loading={false} error={profile.error} onRetry={profile.reload} />;
  const e = profile.data;
  if (!e) {
    return (
      <>
        <PageHeader title="My profile" />
        <div className="card"><p>Your account isn’t linked to an employee record yet. An HR admin links it by giving your employee record the same email address you sign in with.</p></div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={e.full_name} subtitle={`${e.employee_id} · ${e.position}, ${e.department}`} />
      <div className="two-col">
        <section className="card">
          <div className="card-head"><h2>Profile</h2><EmploymentBadge status={e.employment_status} /></div>
          <Facts items={[["Email", e.email], ["Contact", e.contact_number], ["Date hired", formatDate(e.date_hired)], ["Department", e.department]]} />
        </section>
        <section className="card">
          <div className="card-head"><h2>Current salary</h2></div>
          {e.salary ? (
            <Facts items={[["Basic", money(e.salary.basic_salary)], ["Allowance", money(e.salary.allowance)], ["Deductions", money(e.salary.deductions)], ["Net / month", <strong key="n">{money(e.salary.net_salary)}</strong>]]} />
          ) : <p className="muted">Not set yet. Contact HR.</p>}
        </section>
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "attendance"} className={`tab${tab === "attendance" ? " active" : ""}`} onClick={() => setTab("attendance")}>My attendance</button>
        <button role="tab" aria-selected={tab === "payslips"} className={`tab${tab === "payslips" ? " active" : ""}`} onClick={() => setTab("payslips")}>My payslips</button>
        {e.onboarding.total > 0 && <button role="tab" aria-selected={tab === "onboarding"} className={`tab${tab === "onboarding" ? " active" : ""}`} onClick={() => setTab("onboarding")}>Onboarding · {e.onboarding.done}/{e.onboarding.total}</button>}
      </div>
      {tab === "attendance" ? <MyAttendance /> : tab === "payslips" ? <MyPayslips /> : <MyOnboarding />}
    </>
  );
}

function MyAttendance() {
  const { request } = useAuth();
  const [page, setPage] = useState(1);
  const rows = useResource(() => request<Paginated<AttendanceWithEmployee>>(HRMS_ROUTES.me.attendance, { query: { page, pageSize: 20 } }), [page]);
  return (
    <>
      <LoadState loading={rows.loading && !rows.data} error={rows.error} onRetry={rows.reload} />
      {rows.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Date</th><th>Time in</th><th>Time out</th><th>Status</th></tr></thead>
            <tbody>
              {rows.data.data.length === 0 && <tr><td colSpan={4} className="empty">No attendance recorded yet.</td></tr>}
              {rows.data.data.map((a) => <tr key={a.id}><td>{formatDate(a.date)}</td><td>{formatTime(a.time_in)}</td><td>{formatTime(a.time_out)}</td><td><AttendanceBadge status={a.status} /></td></tr>)}
            </tbody>
          </table>
          <Pager page={rows.data} onPage={setPage} />
        </div>
      )}
    </>
  );
}

function MyPayslips() {
  const { request } = useAuth();
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const rows = useResource(() => request<Paginated<Payslip>>(HRMS_ROUTES.me.payslips, { query: { page, pageSize: 20 } }), [page]);
  return (
    <>
      <LoadState loading={rows.loading && !rows.data} error={rows.error} onRetry={rows.reload} />
      {rows.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Pay date</th><th className="num">Gross</th><th className="num">Deductions</th><th className="num">Net pay</th><th /></tr></thead>
            <tbody>
              {rows.data.data.length === 0 && <tr><td colSpan={5} className="empty">No payslips yet.</td></tr>}
              {rows.data.data.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.payroll_date)}</td>
                  <td className="num">{money(p.basic_salary + p.allowance)}</td>
                  <td className="num">{money(p.deductions)}</td>
                  <td className="num"><strong>{money(p.net_salary)}</strong></td>
                  <td className="align-right"><button className="link" onClick={() => setViewing(p)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={rows.data} onPage={setPage} />
        </div>
      )}
      {viewing && (
        <Drawer title="Payslip" subtitle={formatDate(viewing.payroll_date)} onClose={() => setViewing(null)} footer={<button className="btn" onClick={() => window.print()}>Print</button>}>
          <PayslipView payslip={viewing} />
        </Drawer>
      )}
    </>
  );
}

/** Read-only: HR ticks items off as documents and equipment are handed over. */
function MyOnboarding() {
  const { request } = useAuth();
  const tasks = useResource(() => request<OnboardingTask[]>(HRMS_ROUTES.me.onboarding), []);
  const list = tasks.data ?? [];
  return (
    <>
      <LoadState loading={tasks.loading && !tasks.data} error={tasks.error} onRetry={tasks.reload} />
      {tasks.data && (
        <section className="card">
          <div className="card-head"><h2>Your first weeks</h2><Progress done={list.filter((t) => t.done_at).length} total={list.length} /></div>
          <p className="muted small">Bring these to HR. They tick each one off once it’s received.</p>
          <ul className="checklist">
            {list.map((t) => (
              <li key={t.id} className={t.done_at ? "done" : ""}>
                <span className="check"><span aria-hidden="true">{t.done_at ? "✓" : "○"}</span><span>{t.title}</span></span>
                <span className="muted small">{t.category}{t.due_date && !t.done_at ? ` · due ${formatDate(t.due_date)}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
