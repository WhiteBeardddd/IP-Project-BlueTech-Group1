"use client";

import type { AttendanceStatus, AttendanceWithEmployee, EmployeeSummary, Paginated } from "@bluetech/shared";
import { ATTENDANCE_STATUSES, buildPath, HRMS_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import EmployeePicker from "@/components/employee-picker";
import { AttendanceBadge, Drawer, LoadState, PageHeader, Pager } from "@/components/ui";
import { ApiError, errorText } from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDate, formatTime, todayISO } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function AttendancePage() {
  return (
    <RequireAuth permission="viewHrRecords">
      <AttendanceView />
    </RequireAuth>
  );
}

function AttendanceView() {
  const { request, can } = useAuth();
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState<AttendanceStatus | "">("");
  const [employee, setEmployee] = useState<EmployeeSummary | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AttendanceWithEmployee | "new" | null>(null);

  const list = useResource(
    () => request<Paginated<AttendanceWithEmployee>>(HRMS_ROUTES.attendance, { query: { from, to, status, employee_id: employee?.id, page, pageSize: 25 } }),
    [from, to, status, employee?.id, page],
  );

  async function remove(a: AttendanceWithEmployee) {
    if (!window.confirm(`Delete ${a.employee.full_name}’s record for ${formatDate(a.date)}?`)) return;
    try {
      await request(buildPath(HRMS_ROUTES.attendanceRecord, { id: a.id }), { method: "DELETE" });
      list.reload();
    } catch (err) {
      window.alert(errorText(err));
    }
  }

  return (
    <>
      <PageHeader title="Attendance" subtitle="Daily time records. One record per employee per day.">
        {can("editHrRecords") && <button className="btn btn-primary" onClick={() => setEditing("new")}>+ Record attendance</button>}
      </PageHeader>

      <div className="toolbar">
        <label className="inline-field"><span>From</span><input className="input" type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label className="inline-field"><span>To</span><input className="input" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value as AttendanceStatus | ""); setPage(1); }} aria-label="Filter by status">
          <option value="">All statuses</option>
          {ATTENDANCE_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <div className="toolbar-picker"><EmployeePicker label="" value={employee} onChange={(e) => { setEmployee(e); setPage(1); }} /></div>
      </div>

      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Date</th><th>Employee</th><th>Time in</th><th>Time out</th><th>Status</th>{can("editHrRecords") && <th />}</tr></thead>
            <tbody>
              {list.data.data.length === 0 && <tr><td colSpan={6} className="empty">No attendance records for these filters.</td></tr>}
              {list.data.data.map((a) => (
                <tr key={a.id}>
                  <td>{formatDate(a.date)}</td>
                  <td>{a.employee.full_name}<span className="sub mono">{a.employee.employee_id}</span></td>
                  <td>{formatTime(a.time_in)}</td>
                  <td>{formatTime(a.time_out)}</td>
                  <td><AttendanceBadge status={a.status} /></td>
                  {can("editHrRecords") && (
                    <td className="align-right">
                      <button className="link" onClick={() => setEditing(a)}>Edit</button>
                      {can("deleteHrRecords") && <button className="link danger" onClick={() => remove(a)}>Delete</button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}

      {editing && <AttendanceDrawer record={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
    </>
  );
}

function AttendanceDrawer({ record, onClose, onSaved }: { record: AttendanceWithEmployee | null; onClose: () => void; onSaved: () => void }) {
  const { request } = useAuth();
  const [employee, setEmployee] = useState<EmployeeSummary | null>(record?.employee ?? null);
  const [status, setStatus] = useState<AttendanceStatus>(record?.status ?? "Present");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsTimes = status === "Present" || status === "Late";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employee) return setError("Choose an employee.");
    const f = new FormData(event.currentTarget);
    const time = (k: string) => (needsTimes ? String(f.get(k) ?? "") || null : null);
    const body = { date: String(f.get("date")), time_in: time("time_in"), time_out: time("time_out"), status };
    if (body.time_in && body.time_out && body.time_out < body.time_in) return setError("Time out can’t be before time in.");
    setBusy(true);
    setError(null);
    try {
      if (record) await request(buildPath(HRMS_ROUTES.attendanceRecord, { id: record.id }), { method: "PATCH", body });
      else await request(HRMS_ROUTES.attendance, { body: { ...body, employee_id: employee.id } });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? `${employee.full_name} already has a record for that date. Edit it instead.` : errorText(err));
      setBusy(false);
    }
  }

  return (
    <Drawer title={record ? "Edit attendance" : "Record attendance"} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {record ? <div className="field"><span>Employee</span><div className="picked"><strong>{record.employee.full_name}</strong></div></div> : <EmployeePicker value={employee} onChange={setEmployee} />}
        <label className="field"><span>Date</span><input name="date" type="date" required defaultValue={record?.date ?? todayISO()} /></label>
        <label className="field"><span>Status</span><select value={status} onChange={(e) => setStatus(e.target.value as AttendanceStatus)}>{ATTENDANCE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        {needsTimes && (
          <div className="form-row">
            <label className="field"><span>Time in</span><input name="time_in" type="time" defaultValue={record?.time_in?.slice(0, 5) ?? "08:00"} /></label>
            <label className="field"><span>Time out</span><input name="time_out" type="time" defaultValue={record?.time_out?.slice(0, 5) ?? ""} /></label>
          </div>
        )}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Drawer>
  );
}
