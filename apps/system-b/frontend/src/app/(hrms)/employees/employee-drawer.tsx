"use client";

import type {
  AttendanceWithEmployee,
  CreateEmployeeDto,
  Employee,
  EmployeeDetail,
  Paginated,
  Payslip,
  Salary,
} from "@bluetech/shared";
import { buildPath, computeNetSalary, EMPLOYMENT_STATUSES, HRMS_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import { AttendanceBadge, Drawer, EmploymentBadge, Facts, LoadState, Section } from "@/components/ui";
import { ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatTime, money } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export function EmployeeDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { request, can } = useAuth();
  const detail = useResource(() => request<EmployeeDetail>(buildPath(HRMS_ROUTES.employee, { id })), [id]);
  const [editing, setEditing] = useState<"profile" | "salary" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(e: EmployeeDetail) {
    if (!window.confirm(`Delete ${e.full_name} (${e.employee_id})? Their salary, attendance and payroll records are deleted too. This can’t be undone.`)) return;
    try {
      await request(buildPath(HRMS_ROUTES.employee, { id }), { method: "DELETE" });
      onChanged();
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
  }

  const e = detail.data;
  return (
    <Drawer
      title={e ? e.full_name : "Employee"}
      subtitle={e && <span className="mono">{e.employee_id} · {e.position}</span>}
      onClose={onClose}
      footer={e && can("deleteHrRecords") && <button className="btn btn-danger-ghost" onClick={() => remove(e)}>Delete employee</button>}
    >
      <LoadState loading={detail.loading && !e} error={detail.error} onRetry={detail.reload} />
      {error && <div className="alert alert-error">{error}</div>}
      {e && (
        <>
          <Section title="Profile" action={can("editHrRecords") && editing !== "profile" && <button className="link" onClick={() => setEditing("profile")}>Edit</button>}>
            {editing === "profile" ? (
              <EmployeeForm
                initial={e}
                submitLabel="Save"
                onCancel={() => setEditing(null)}
                onSubmit={async (body) => {
                  const updated = await request<Employee>(buildPath(HRMS_ROUTES.employee, { id }), { method: "PATCH", body });
                  detail.setData({ ...e, ...updated });
                  setEditing(null);
                  onChanged();
                }}
              />
            ) : (
              <Facts items={[
                ["Status", <EmploymentBadge key="s" status={e.employment_status} />],
                ["Department", e.department],
                ["Email", <a key="m" href={`mailto:${e.email}`}>{e.email}</a>],
                ["Contact", e.contact_number],
                ["Date hired", formatDate(e.date_hired)],
              ]} />
            )}
          </Section>

          <Section title="Salary" action={can("editHrRecords") && editing !== "salary" && <button className="link" onClick={() => setEditing("salary")}>{e.salary ? "Edit" : "Set salary"}</button>}>
            {editing === "salary" ? (
              <SalaryForm
                initial={e.salary}
                onCancel={() => setEditing(null)}
                onSubmit={async (body) => {
                  const salary = await request<Salary>(buildPath(HRMS_ROUTES.employeeSalary, { id }), { method: "PUT", body });
                  detail.setData({ ...e, salary });
                  setEditing(null);
                }}
              />
            ) : e.salary ? (
              <Facts items={[
                ["Basic", money(e.salary.basic_salary)],
                ["Allowance", money(e.salary.allowance)],
                ["Deductions", money(e.salary.deductions)],
                ["Net / month", <strong key="n">{money(e.salary.net_salary)}</strong>],
              ]} />
            ) : <p className="muted">No salary record yet, so this employee is skipped by payroll runs.</p>}
          </Section>

          <RecentAttendance employeeId={id} />
          <RecentPayslips employeeId={id} />
        </>
      )}
    </Drawer>
  );
}

function RecentAttendance({ employeeId }: { employeeId: string }) {
  const { request } = useAuth();
  const rows = useResource(() => request<Paginated<AttendanceWithEmployee>>(HRMS_ROUTES.attendance, { query: { employee_id: employeeId, pageSize: 7 } }), [employeeId]);
  return (
    <Section title="Recent attendance">
      <LoadState loading={rows.loading && !rows.data} error={rows.error} />
      {rows.data?.data.length === 0 && <p className="muted">No attendance recorded.</p>}
      {!!rows.data?.data.length && (
        <table className="table compact">
          <tbody>{rows.data.data.map((a) => <tr key={a.id}><td>{formatDate(a.date)}</td><td>{formatTime(a.time_in)} – {formatTime(a.time_out)}</td><td><AttendanceBadge status={a.status} /></td></tr>)}</tbody>
        </table>
      )}
    </Section>
  );
}

function RecentPayslips({ employeeId }: { employeeId: string }) {
  const { request } = useAuth();
  const rows = useResource(() => request<Paginated<Payslip>>(HRMS_ROUTES.payroll, { query: { employee_id: employeeId, pageSize: 3 } }), [employeeId]);
  return (
    <Section title="Recent payroll">
      <LoadState loading={rows.loading && !rows.data} error={rows.error} />
      {rows.data?.data.length === 0 && <p className="muted">No payroll yet.</p>}
      {!!rows.data?.data.length && (
        <table className="table compact">
          <tbody>{rows.data.data.map((p) => <tr key={p.id}><td>{formatDate(p.payroll_date)}</td><td className="num">{money(p.net_salary)}</td></tr>)}</tbody>
        </table>
      )}
    </Section>
  );
}

export function NewEmployeeDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: (e: Employee) => void }) {
  const { request } = useAuth();
  return (
    <Drawer title="Add employee" subtitle="The employee ID (EMP-xxxx) is assigned automatically." onClose={onClose}>
      <EmployeeForm
        submitLabel="Create employee"
        onCancel={onClose}
        onSubmit={async (body) => onCreated(await request<Employee>(HRMS_ROUTES.employees, { body }))}
      />
    </Drawer>
  );
}

function EmployeeForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: Employee; submitLabel: string; onSubmit: (b: CreateEmployeeDto) => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        full_name: text("full_name"),
        email: text("email"),
        contact_number: text("contact_number") || null,
        position: text("position"),
        department: text("department"),
        date_hired: text("date_hired") || undefined,
        employment_status: f.get("employment_status") as CreateEmployeeDto["employment_status"],
      });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "An employee with this email already exists." : errorText(err));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field"><span>Full name</span><input name="full_name" required maxLength={200} defaultValue={initial?.full_name} /></label>
      <label className="field"><span>Email</span><input name="email" type="email" required defaultValue={initial?.email} /></label>
      <div className="form-row">
        <label className="field"><span>Position</span><input name="position" required defaultValue={initial?.position} /></label>
        <label className="field"><span>Department</span><input name="department" required defaultValue={initial?.department} /></label>
      </div>
      <div className="form-row">
        <label className="field"><span>Contact number</span><input name="contact_number" maxLength={50} defaultValue={initial?.contact_number ?? ""} /></label>
        <label className="field"><span>Date hired</span><input name="date_hired" type="date" defaultValue={initial?.date_hired} /></label>
      </div>
      <label className="field"><span>Employment status</span><select name="employment_status" defaultValue={initial?.employment_status ?? "Probationary"}>{EMPLOYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="form-actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function SalaryForm({ initial, onSubmit, onCancel }: { initial: Salary | null; onSubmit: (b: { basic_salary: number; allowance: number; deductions: number }) => Promise<void>; onCancel: () => void }) {
  const [values, setValues] = useState({
    basic_salary: initial?.basic_salary ?? 0,
    allowance: initial?.allowance ?? 0,
    deductions: initial?.deductions ?? 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: Number(e.target.value) }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-row three">
        <label className="field"><span>Basic (₱)</span><input type="number" min={0} step="0.01" required value={values.basic_salary} onChange={set("basic_salary")} /></label>
        <label className="field"><span>Allowance (₱)</span><input type="number" min={0} step="0.01" value={values.allowance} onChange={set("allowance")} /></label>
        <label className="field"><span>Deductions (₱)</span><input type="number" min={0} step="0.01" value={values.deductions} onChange={set("deductions")} /></label>
      </div>
      <p className="net-preview">Net salary: <strong>{money(computeNetSalary(values))}</strong> / month</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="form-actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save salary"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
