"use client";

import type { Paginated, SalaryWithEmployee } from "@bluetech/shared";
import { HRMS_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { useState } from "react";
import { EmploymentBadge, LoadState, PageHeader, Pager } from "@/components/ui";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDate, money } from "@/lib/format";
import { useDepartments } from "@/lib/use-departments";
import { useResource } from "@/lib/use-resource";

export default function SalariesPage() {
  return (
    <RequireAuth permission="viewHrRecords">
      <Salaries />
    </RequireAuth>
  );
}

function Salaries() {
  const { request } = useAuth();
  const departments = useDepartments();
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = useResource(
    () => request<Paginated<SalaryWithEmployee>>(HRMS_ROUTES.salaries, { query: { department, search, page, pageSize: 25 } }),
    [department, search, page],
  );
  const rows = list.data?.data ?? [];
  const sum = (k: "basic_salary" | "allowance" | "deductions" | "net_salary") => rows.reduce((t, r) => t + r[k], 0);

  return (
    <>
      <PageHeader title="Salaries" subtitle="Current monthly compensation per employee. Payroll runs copy these figures; change one from the employee’s record." />
      <div className="toolbar">
        <input className="input search" type="search" placeholder="Search name or employee ID" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search" />
        <select className="input" value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); }} aria-label="Department">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>
      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Employee</th><th>Status</th><th className="num">Basic</th><th className="num">Allowance</th><th className="num">Deductions</th><th className="num">Net / month</th><th>Updated</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={7} className="empty">No salaries match.</td></tr>}
              {rows.map((s) => (
                <tr key={s.id}>
                  <td><Link className="row-link" href={`/employees?open=${s.employee.id}`}>{s.employee.full_name}</Link><span className="sub">{s.employee.employee_id} · {s.employee.position}, {s.employee.department}</span></td>
                  <td><EmploymentBadge status={s.employee.employment_status} /></td>
                  <td className="num">{money(s.basic_salary)}</td>
                  <td className="num">{money(s.allowance)}</td>
                  <td className="num">{money(s.deductions)}</td>
                  <td className="num"><strong>{money(s.net_salary)}</strong></td>
                  <td className="muted">{formatDate(s.updated_at)}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 1 && (
              <tfoot><tr><td colSpan={2}>Total on this page</td><td className="num">{money(sum("basic_salary"))}</td><td className="num">{money(sum("allowance"))}</td><td className="num">{money(sum("deductions"))}</td><td className="num">{money(sum("net_salary"))}</td><td /></tr></tfoot>
            )}
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}
    </>
  );
}
