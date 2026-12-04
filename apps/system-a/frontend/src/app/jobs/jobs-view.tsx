"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import type { HomeContent, JobsPage } from "@bluetech/shared";
import { EMPLOYMENT_TYPES, JOB_BOARD_ROUTES, WORK_SETUPS } from "@bluetech/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { EmptyState, JobListSkeleton, JobRow, LoadError, StaleNotice } from "../components/ui";

const PAGE_SIZE = 15;

export default function JobsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const search = params.get("search") ?? "";
  const department = params.get("department") ?? "";
  const workSetup = params.get("work_setup") ?? "";
  const type = params.get("employment_type") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;
  const [draft, setDraft] = useState(search);

  // Departments for the filter come from the company profile (live from the HRMS).
  const home = useResource(() => api<HomeContent>(JOB_BOARD_ROUTES.home), []);
  const jobs = useResource(
    () => api<JobsPage>(JOB_BOARD_ROUTES.jobs, { query: { search, department, work_setup: workSetup, employment_type: type, page, pageSize: PAGE_SIZE } }),
    [search, department, workSetup, type, page],
  );

  // Debounce typing into the URL.
  useEffect(() => {
    if (draft === search) return;
    const t = setTimeout(() => setParams({ search: draft }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  function setParams(next: Record<string, string>) {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (!("page" in next)) p.delete("page");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const departments = home.data?.company?.departments.map((d) => d.name) ?? [];
  const filtered = !!(search || department || workSetup || type);
  const data = jobs.data;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <main className="page container">
      <header className="page-head">
        <h1>Open roles</h1>
        <p className="section-lede">{data ? `${data.total} ${data.total === 1 ? "role" : "roles"}${filtered ? " match your filters" : " open now"}` : "Loading roles"}</p>
      </header>

      <div className="filters" role="search">
        <label className="filter-search">
          <span className="sr-only">Search</span>
          <MagnifyingGlass size={18} aria-hidden="true" />
          <input type="search" placeholder="Search title or skill" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <Select label="Team" value={department} onChange={(v) => setParams({ department: v })} options={departments} all="All teams" />
        <Select label="Work setup" value={workSetup} onChange={(v) => setParams({ work_setup: v })} options={[...WORK_SETUPS]} all="Any setup" />
        <Select label="Type" value={type} onChange={(v) => setParams({ employment_type: v })} options={[...EMPLOYMENT_TYPES]} all="Any type" />
        {filtered && (
          <button type="button" className="btn btn-ghost" onClick={() => { setDraft(""); router.replace(pathname, { scroll: false }); }}>
            <X size={16} aria-hidden="true" /> Clear
          </button>
        )}
      </div>

      {data?.stale && <StaleNotice />}
      {jobs.error && <LoadError error={jobs.error} onRetry={jobs.reload} />}
      {!data && !jobs.error && <JobListSkeleton />}
      {data && (data.data.length === 0 ? (
        <EmptyState title={filtered ? "No roles match those filters" : "No open roles right now"}>
          {filtered ? "Try a broader search or clear the filters." : "New roles appear here as soon as the HR team publishes them."}
        </EmptyState>
      ) : (
        <>
          <ul className={`job-list${jobs.loading ? " is-loading" : ""}`}>{data.data.map((job) => <JobRow key={job.id} job={job} />)}</ul>
          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })}>Next</button>
            </nav>
          )}
        </>
      ))}
    </main>
  );
}

function Select({ label, value, onChange, options, all }: { label: string; value: string; onChange: (v: string) => void; options: string[]; all: string }) {
  return (
    <label className="filter-select">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{all}</option>
        {[...new Set(value ? [value, ...options] : options)].map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}
