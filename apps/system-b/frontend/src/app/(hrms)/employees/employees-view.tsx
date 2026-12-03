"use client";

import type { Employee, EmploymentStatus, Paginated } from "@bluetech/shared";
import { EMPLOYMENT_STATUSES, HRMS_ROUTES } from "@bluetech/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { EmploymentBadge, LoadState, PageHeader, Pager } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { EmployeeDrawer, NewEmployeeDrawer } from "./employee-drawer";

export default function EmployeesView() {
  const { request, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openId = params.get("open");

  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState<EmploymentStatus | "">("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const list = useResource(
    () => request<Paginated<Employee>>(HRMS_ROUTES.employees, { query: { search: applied, department, employment_status: status, page, pageSize: 20 } }),
    [applied, department, status, page],
  );

  const open = (id: string | null) => router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });

  return (
    <>
      <PageHeader title="Employees" subtitle="The employee directory. Select someone to see their profile, salary and records.">
        {can("editHrRecords") && <button className="btn btn-primary" onClick={() => setCreating(true)}>+ Add employee</button>}
      </PageHeader>

      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setApplied(search.trim()); setPage(1); }}>
        <input className="input search" type="search" placeholder="Search name, email or EMP-…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search employees" />
        <input className="input" placeholder="Department" value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); }} aria-label="Filter by department" />
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value as EmploymentStatus | ""); setPage(1); }} aria-label="Filter by status">
          <option value="">All statuses</option>
          {EMPLOYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn" type="submit">Search</button>
      </form>

      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>ID</th><th>Name</th><th>Position</th><th>Department</th><th>Status</th><th>Hired</th></tr></thead>
            <tbody>
              {list.data.data.length === 0 && <tr><td colSpan={6} className="empty">No employees match.</td></tr>}
              {list.data.data.map((e) => (
                <tr key={e.id} className="clickable" onClick={() => open(e.id)}>
                  <td className="mono">{e.employee_id}</td>
                  <td><button className="row-link" onClick={(ev) => { ev.stopPropagation(); open(e.id); }}>{e.full_name}</button><span className="sub">{e.email}</span></td>
                  <td>{e.position}</td>
                  <td>{e.department}</td>
                  <td><EmploymentBadge status={e.employment_status} /></td>
                  <td>{formatDate(e.date_hired)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}

      {openId && <EmployeeDrawer id={openId} onClose={() => open(null)} onChanged={list.reload} />}
      {creating && <NewEmployeeDrawer onClose={() => setCreating(false)} onCreated={(emp) => { setCreating(false); list.reload(); open(emp.id); }} />}
    </>
  );
}
