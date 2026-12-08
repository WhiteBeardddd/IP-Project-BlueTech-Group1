"use client";

import type { EmployeeDetail, OnboardingOverviewRow, OnboardingTask } from "@bluetech/shared";
import { buildPath, HRMS_ROUTES, ONBOARDING_CATEGORIES } from "@bluetech/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Drawer, EmptyState, LoadState, PageHeader, Progress } from "@/components/ui";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function OnboardingView() {
  const { request } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const employeeId = useSearchParams().get("employee");
  const [showDone, setShowDone] = useState(false);
  const rows = useResource(() => request<OnboardingOverviewRow[]>(HRMS_ROUTES.onboarding), []);
  const open = (id: string | null) => router.replace(id ? `${pathname}?employee=${id}` : pathname, { scroll: false });

  const all = rows.data ?? [];
  const visible = all.filter((r) => showDone || r.done < r.total);
  const today = todayISO();

  return (
    <>
      <PageHeader title="Onboarding" subtitle="Documents, government IDs, equipment and accounts for each new hire. A checklist is created automatically when someone is hired from the pipeline." />
      <div className="toolbar">
        <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show completed</label>
      </div>
      <LoadState loading={rows.loading && !rows.data} error={rows.error} onRetry={rows.reload} />
      {rows.data && (visible.length === 0 ? (
        <EmptyState title={all.length ? "Everyone is fully onboarded" : "No onboarding checklists yet"}>
          Hiring an applicant from the Applicants board starts their checklist here.
        </EmptyState>
      ) : (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Employee</th><th>Started</th><th>Progress</th><th>Next due</th></tr></thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.employee.id} className="clickable" onClick={() => open(r.employee.id)}>
                  <td><button type="button" className="row-link">{r.employee.full_name}</button><span className="sub">{r.employee.employee_id} · {r.employee.position}, {r.employee.department}</span></td>
                  <td className="muted">{formatDate(r.employee.date_hired)}</td>
                  <td><Progress done={r.done} total={r.total} /></td>
                  <td className={r.next_due && r.next_due < today ? "overdue" : "muted"}>{r.next_due ? `${formatDate(r.next_due)}${r.next_due < today ? " · overdue" : ""}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {employeeId && <Checklist employeeId={employeeId} onClose={() => open(null)} onChanged={rows.reload} />}
    </>
  );
}

export function Checklist({ employeeId, onClose, onChanged }: { employeeId: string; onClose: () => void; onChanged: () => void }) {
  const { request, can } = useAuth();
  const employee = useResource(() => request<EmployeeDetail>(buildPath(HRMS_ROUTES.employee, { id: employeeId })), [employeeId]);
  const tasks = useResource(() => request<OnboardingTask[]>(buildPath(HRMS_ROUTES.onboardingEmployee, { employeeId })), [employeeId]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = tasks.data ?? [];
  const today = todayISO();

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (t: OnboardingTask) => run(async () => {
    const updated = await request<OnboardingTask>(buildPath(HRMS_ROUTES.onboardingTask, { id: t.id }), { method: "PATCH", body: { done: !t.done_at } });
    tasks.setData(list.map((x) => (x.id === t.id ? updated : x)));
  });
  const remove = (t: OnboardingTask) => run(async () => {
    await request(buildPath(HRMS_ROUTES.onboardingTask, { id: t.id }), { method: "DELETE" });
    tasks.setData(list.filter((x) => x.id !== t.id));
  });
  const addDefaults = () => run(async () => {
    tasks.setData(await request<OnboardingTask[]>(buildPath(HRMS_ROUTES.onboardingDefaults, { employeeId }), { body: {} }));
  });
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run(async () => {
      const created = await request<OnboardingTask>(buildPath(HRMS_ROUTES.onboardingTasks, { employeeId }), {
        body: { title: String(f.get("title")).trim(), category: f.get("category"), due_date: String(f.get("due_date") || "") || null },
      });
      tasks.setData([...list, created]);
      form.reset();
    });
  }

  const done = list.filter((t) => t.done_at).length;
  const e = employee.data;

  return (
    <Drawer
      title={e?.full_name ?? "Onboarding"}
      subtitle={e && <>{e.employee_id} · {e.position} · started {formatDate(e.date_hired)}</>}
      onClose={onClose}
    >
      <LoadState loading={tasks.loading && !tasks.data} error={tasks.error ?? employee.error} onRetry={tasks.reload} />
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {tasks.data && (
        <>
          <div className="checklist-head"><Progress done={done} total={list.length} />{list.length === 0 && <button className="btn btn-sm" disabled={busy} onClick={addDefaults}>Add the standard checklist</button>}</div>
          {ONBOARDING_CATEGORIES.map((cat) => {
            const items = list.filter((t) => t.category === cat);
            if (!items.length) return null;
            return (
              <section key={cat} className="drawer-section">
                <div className="section-head"><h3>{cat}</h3><span className="muted small">{items.filter((t) => t.done_at).length}/{items.length}</span></div>
                <ul className="checklist">
                  {items.map((t) => (
                    <li key={t.id} className={t.done_at ? "done" : ""}>
                      <label className="check">
                        <input type="checkbox" checked={!!t.done_at} disabled={busy} onChange={() => toggle(t)} />
                        <span>{t.title}</span>
                      </label>
                      <span className={`small ${!t.done_at && t.due_date && t.due_date < today ? "overdue" : "muted"}`}>
                        {t.done_at ? `Done ${formatDate(t.done_at)}` : t.due_date ? `Due ${formatDate(t.due_date)}` : ""}
                      </span>
                      {can("deleteHrRecords") && <button type="button" className="link danger" disabled={busy} onClick={() => remove(t)} aria-label={`Remove ${t.title}`}>×</button>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <section className="drawer-section">
            <div className="section-head"><h3>Add a task</h3></div>
            <form className="form" onSubmit={add}>
              <label className="field"><span>Task</span><input name="title" required maxLength={200} placeholder="e.g. Parking slot assigned" /></label>
              <div className="form-row">
                <label className="field"><span>Category</span><select name="category">{ONBOARDING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label className="field"><span>Due</span><input name="due_date" type="date" /></label>
              </div>
              <div className="form-actions"><button className="btn" disabled={busy}>Add task</button></div>
            </form>
          </section>
        </>
      )}
    </Drawer>
  );
}
