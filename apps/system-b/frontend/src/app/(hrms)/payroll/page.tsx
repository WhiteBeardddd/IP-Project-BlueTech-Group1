"use client";

import type { EmployeeSummary, GeneratePayrollRunResponse, Paginated, Payslip } from "@bluetech/shared";
import { buildPath, HRMS_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import EmployeePicker from "@/components/employee-picker";
import { Drawer, LoadState, PageHeader, Pager, PayslipView } from "@/components/ui";
import { errorText } from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDate, money, todayISO } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function PayrollPage() {
  return (
    <RequireAuth permission="viewHrRecords">
      <PayrollView />
    </RequireAuth>
  );
}

function PayrollView() {
  const { request, can } = useAuth();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [employee, setEmployee] = useState<EmployeeSummary | null>(null);
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const [running, setRunning] = useState(false);

  const list = useResource(
    () => request<Paginated<Payslip>>(HRMS_ROUTES.payroll, { query: { from, to, employee_id: employee?.id, page, pageSize: 25 } }),
    [from, to, employee?.id, page],
  );
  const pageTotal = list.data?.data.reduce((sum, p) => sum + p.net_salary, 0) ?? 0;

  async function remove(p: Payslip) {
    if (!window.confirm(`Delete the ${formatDate(p.payroll_date)} payroll record for ${p.employee.full_name}?`)) return;
    try {
      await request(buildPath(HRMS_ROUTES.payrollRecord, { id: p.id }), { method: "DELETE" });
      setViewing(null);
      list.reload();
    } catch (err) {
      window.alert(errorText(err));
    }
  }

  return (
    <>
      <PageHeader title="Payroll" subtitle="Each payroll record snapshots the employee’s salary on the pay date.">
        {can("editHrRecords") && <button className="btn btn-primary" onClick={() => setRunning(true)}>Run payroll</button>}
      </PageHeader>

      <div className="toolbar">
        <label className="inline-field"><span>From</span><input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label className="inline-field"><span>To</span><input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        <div className="toolbar-picker"><EmployeePicker label="" value={employee} onChange={(e) => { setEmployee(e); setPage(1); }} /></div>
      </div>

      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Pay date</th><th>Employee</th><th className="num">Basic</th><th className="num">Allowance</th><th className="num">Deductions</th><th className="num">Net</th></tr></thead>
            <tbody>
              {list.data.data.length === 0 && <tr><td colSpan={6} className="empty">No payroll records. Use “Run payroll” to generate payslips.</td></tr>}
              {list.data.data.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => setViewing(p)}>
                  <td>{formatDate(p.payroll_date)}</td>
                  <td><button className="row-link" onClick={(e) => { e.stopPropagation(); setViewing(p); }}>{p.employee.full_name}</button><span className="sub mono">{p.employee.employee_id}</span></td>
                  <td className="num">{money(p.basic_salary)}</td>
                  <td className="num">{money(p.allowance)}</td>
                  <td className="num">{money(p.deductions)}</td>
                  <td className="num"><strong>{money(p.net_salary)}</strong></td>
                </tr>
              ))}
            </tbody>
            {list.data.data.length > 1 && <tfoot><tr><td colSpan={5}>Total on this page</td><td className="num"><strong>{money(pageTotal)}</strong></td></tr></tfoot>}
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}

      {viewing && (
        <Drawer
          title="Payslip"
          subtitle={`${viewing.employee.full_name} · ${formatDate(viewing.payroll_date)}`}
          onClose={() => setViewing(null)}
          footer={<>
            <button className="btn" onClick={() => window.print()}>Print</button>
            {can("deleteHrRecords") && <button className="btn btn-danger-ghost" onClick={() => remove(viewing)}>Delete record</button>}
          </>}
        >
          <PayslipView payslip={viewing} />
        </Drawer>
      )}
      {running && <RunPayrollDrawer onClose={() => setRunning(false)} onDone={list.reload} />}
    </>
  );
}

function RunPayrollDrawer({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { request } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratePayrollRunResponse | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payroll_date = String(new FormData(event.currentTarget).get("payroll_date"));
    setBusy(true);
    setError(null);
    try {
      setResult(await request<GeneratePayrollRunResponse>(HRMS_ROUTES.payrollRun, { body: { payroll_date } }));
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const noSalary = result?.skipped.filter((s) => s.reason === "no_salary_record").length ?? 0;
  const already = result?.skipped.filter((s) => s.reason === "already_generated").length ?? 0;

  return (
    <Drawer title="Run payroll" subtitle="Creates a payslip for every employee who has not resigned or been terminated." onClose={onClose}>
      {result ? (
        <>
          <div className="alert alert-success" role="status">
            Created <strong>{result.created.length}</strong> payslip{result.created.length === 1 ? "" : "s"} for {formatDate(result.payroll_date)}
            {" "}totalling <strong>{money(result.created.reduce((s, p) => s + p.net_salary, 0))}</strong>.
          </div>
          {already > 0 && <p className="muted">{already} employee{already === 1 ? " was" : "s were"} already paid for this date and left unchanged.</p>}
          {noSalary > 0 && <div className="alert alert-warning">{noSalary} employee{noSalary === 1 ? " has" : "s have"} no salary record and {noSalary === 1 ? "was" : "were"} skipped. Set their salary in the employee directory, then run payroll again.</div>}
          <div className="form-actions"><button className="btn btn-primary" onClick={onClose}>Done</button></div>
        </>
      ) : (
        <form className="form" onSubmit={submit}>
          <label className="field"><span>Pay date</span><input name="payroll_date" type="date" required defaultValue={todayISO()} /></label>
          <p className="muted">Amounts are copied from each employee’s current salary. Running it again for the same date only fills in anyone who was missed.</p>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="form-actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? "Generating…" : "Generate payslips"}</button>
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
          </div>
        </form>
      )}
    </Drawer>
  );
}
