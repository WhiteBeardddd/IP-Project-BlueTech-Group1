"use client";

import { Briefcase, MagnifyingGlass, SlidersHorizontal, UserCircle, X } from "@phosphor-icons/react";
import type { HomeContent, JobsPage } from "@bluetech/shared";
import { EMPLOYMENT_TYPES, JOB_BOARD_ROUTES, WORK_SETUPS } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useResource } from "@/lib/use-resource";
import { EmptyState, JobListSkeleton, JobRow, LoadError, StaleNotice } from "../components/ui";

const PAGE_SIZE = 15;

export default function JobsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { account } = useAuth();
  const search = params.get("search") ?? "";
  const department = params.get("department") ?? "";
  const workSetup = params.get("work_setup") ?? "";
  const type = params.get("employment_type") ?? "";
  const page = Math.max(1, Math.floor(Number(params.get("page") ?? 1)) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const home = useResource(() => api<HomeContent>(JOB_BOARD_ROUTES.home), []);
  const jobs = useResource(() => api<JobsPage>(JOB_BOARD_ROUTES.jobs, { query: { search, department, work_setup: workSetup, employment_type: type, page, pageSize: PAGE_SIZE } }), [search, department, workSetup, type, page]);

  function setParams(next: Record<string, string>) {
    const updated = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) { if (value) updated.set(key, value); else updated.delete(key); }
    if (!("page" in next)) updated.delete("page");
    router.push(updated.size ? `${pathname}?${updated}` : pathname, { scroll: false });
  }
  function clear() { router.push(pathname, { scroll: false }); }
  const departments = [...new Set([department, ...(home.data?.company?.departments.map(team => team.name) ?? [])].filter(Boolean))];
  const activeFilters = [{ key: "search", value: search }, { key: "department", value: department }, { key: "work_setup", value: workSetup }, { key: "employment_type", value: type }].filter(filter => filter.value);
  const data = jobs.data;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <main className="jobs-board">
      <section className="jobs-banner"><div className="container"><nav className="board-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span>Jobs</span></nav><h1>Find the role that feels like you.</h1><p>Explore opportunities at BlueTech. Your next chapter starts here.</p><JobSearch key={search} initial={search} onSearch={value => setParams({ search: value })} /></div></section>
      <div className="container jobs-browser">
        <aside className={`jobs-sidebar${filtersOpen ? " filters-open" : ""}`} aria-label="Job filters">
          <button className="mobile-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="job-filter-fields" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={19} aria-hidden="true" />Filters{activeFilters.length > 0 && <span>{activeFilters.length}</span>}</button>
          <div className="job-filter-fields" id="job-filter-fields">
            <div className="filters-heading"><h2>Filter jobs</h2>{activeFilters.length > 0 && <button type="button" onClick={clear}>Reset all</button>}</div>
            <label className="department-filter" htmlFor="department-filter"><span>Department</span><select id="department-filter" name="department" value={department} onChange={event => setParams({ department: event.target.value })}><option value="">All departments</option>{departments.map(name => <option key={name}>{name}</option>)}</select></label>
            <FilterGroup label="Work arrangement" name="work_setup" value={workSetup} options={[...WORK_SETUPS]} onChange={value => setParams({ work_setup: value })} />
            <FilterGroup label="Employment type" name="employment_type" value={type} options={[...EMPLOYMENT_TYPES]} onChange={value => setParams({ employment_type: value })} />
          </div>
          <div className="candidate-sidebar"><UserCircle size={30} aria-hidden="true" /><h3>{account ? "Your applications, together." : "Ready for your next chapter?"}</h3><p>{account ? "Keep track of the roles you have applied for and what happens next." : "Create an account to apply and follow every step of your application."}</p><Link className="btn" href={account?.role === "APPLICANT" ? "/applications" : account ? "/about" : "/register"}>{account?.role === "APPLICANT" ? "My applications" : account ? "About BlueTech" : "Create account"}</Link></div>
        </aside>
        <section className="jobs-results" aria-label="Job search results" aria-busy={jobs.loading}>
          <header className="jobs-results-heading"><div><h2 aria-live="polite">{data ? `${data.total} ${data.total === 1 ? "opportunity" : "opportunities"}${activeFilters.length ? " found" : " to explore"}` : "Finding opportunities…"}</h2><p>{department || "All departments"} at BlueTech</p></div><span>Newest first</span></header>
          {activeFilters.length > 0 && <div className="active-job-filters" aria-label="Active filters">{activeFilters.map(filter => <button key={filter.key} type="button" onClick={() => setParams({ [filter.key]: "" })} aria-label={`Remove ${filter.value} filter`}>{filter.value}<X size={13} aria-hidden="true" /></button>)}<button className="clear-filters" type="button" onClick={clear}>Clear all</button></div>}
          {data?.stale && <StaleNotice />}
          {jobs.error && <LoadError error={jobs.error} onRetry={jobs.reload} />}
          {!data && !jobs.error && <JobListSkeleton />}
          {data && (data.data.length === 0 ? <div className="jobs-empty"><Briefcase size={38} aria-hidden="true" /><EmptyState title={activeFilters.length ? "Let’s widen your search." : "No open roles just yet."} action={activeFilters.length ? <button className="btn" type="button" onClick={clear}>Clear filters</button> : <Link className="btn" href="/about">Explore our teams</Link>}>{activeFilters.length ? "We couldn’t find a match. Try a different keyword or remove a filter to see more opportunities." : "New opportunities will appear here when our hiring team publishes them. In the meantime, get to know BlueTech."}</EmptyState></div> : <><ul className={`job-list browser-job-list${jobs.loading ? " is-loading" : ""}`}>{data.data.map(job => <JobRow key={job.id} job={job} />)}</ul>{pages > 1 && <nav className="pager" aria-label="Job result pages"><button className="btn" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>Previous</button><span>Page {page} of {pages}</span><button className="btn" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })}>Next</button></nav>}</>)}
        </section>
      </div>
    </main>
  );
}

function JobSearch({ initial, onSearch }: { initial: string; onSearch: (value: string) => void }) {
  const [draft, setDraft] = useState(initial);
  function submit(event: FormEvent) { event.preventDefault(); onSearch(draft.trim()); }
  return <form className="jobs-search-form" role="search" onSubmit={submit}><label htmlFor="jobs-search" className="sr-only">Job title, team or location</label><MagnifyingGlass size={23} aria-hidden="true" /><input id="jobs-search" name="search" type="search" autoComplete="off" maxLength={100} placeholder="Job title, team or location…" value={draft} onChange={event => setDraft(event.target.value)} /><button className="btn btn-primary" type="submit">Search jobs</button></form>;
}

function FilterGroup({ label, name, value, options, onChange }: { label: string; name: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <fieldset className="job-filter-group"><legend>{label}</legend>{["", ...new Set(value && !options.includes(value) ? [value, ...options] : options)].map(option => <label key={option || "all"}><input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} /><span>{option || "All options"}</span></label>)}</fieldset>;
}
