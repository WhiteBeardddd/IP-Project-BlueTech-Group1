"use client";

import type { JobListing, JobSort, Paginated } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/api";
import { salaryRange, timeAgo } from "@/lib/format";
import { BriefcaseIcon, PinIcon, SearchIcon } from "./icons";

const departments = ["All", "Logistics", "Finance", "Operations", "HR"] as const;
const PAGE_SIZE = 8;

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<JobListing> };

export default function JobBoard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // The URL is the source of truth, so results are shareable and Back works.
  const search = params.get("search") ?? "";
  const location = params.get("location") ?? "";
  const department = params.get("department") ?? "All";
  const sort: JobSort = params.get("sort") === "title" ? "title" : "newest";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [keyword, setKeyword] = useState(search);
  const [place, setPlace] = useState(location);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((s) => (s.kind === "ready" ? s : { kind: "loading" }));
    api<Paginated<JobListing>>(JOB_BOARD_ROUTES.publicJobs, {
      query: {
        search,
        location,
        department: department === "All" ? undefined : department,
        sort,
        page,
        pageSize: PAGE_SIZE,
      },
      signal: controller.signal,
    })
      .then((result) => setState({ kind: "ready", result }))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setState({ kind: "error", message: errorText(err) });
      });
    return () => controller.abort();
  }, [search, location, department, sort, page, reloadKey]);

  function update(changes: Record<string, string | number | undefined>, scroll = false) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === "" || value === "All" || (key === "page" && value === 1) || (key === "sort" && value === "newest")) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    if (scroll) document.getElementById("jobs-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ search: keyword.trim(), location: place.trim(), page: 1 });
  }

  function clearFilters() {
    setKeyword("");
    setPlace("");
    router.replace(pathname, { scroll: false });
  }

  const result = state.kind === "ready" ? state.result : null;
  const pageCount = result ? Math.ceil(result.total / result.pageSize) : 0;
  const firstResult = result && result.total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastResult = result ? Math.min(page * PAGE_SIZE, result.total) : 0;

  return (
    <main className="main-content jobs-page">
      <section className="intro" aria-labelledby="page-title">
        <div className="intro-kicker"><span /> CAREERS AT BLUETECH</div>
        <div className="intro-heading-row">
          <div>
            <h1 id="page-title">Open Positions</h1>
            <p className="intro-copy">Find your next opportunity and do work that moves us forward.</p>
          </div>
          {result && <div className="open-count"><strong>{result.total}</strong><span>{result.total === 1 ? "role" : "roles"} open</span></div>}
        </div>

        <form className="search-panel" onSubmit={submitSearch}>
          <label className="search-field keyword-field"><SearchIcon /><span className="sr-only">Search by keyword</span><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Job title, keyword, or team" /></label>
          <span className="search-divider" />
          <label className="search-field location-field"><PinIcon /><span className="sr-only">Search by location</span><input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City or region" /></label>
          <button className="search-button" type="submit"><SearchIcon /> Search</button>
        </form>
      </section>

      <section id="jobs-results" className="jobs-section" aria-label="Job listings">
        <div className="list-toolbar">
          <div className="filter-list" role="group" aria-label="Filter by department">
            {departments.map((item) => (
              <button key={item} type="button" onClick={() => update({ department: item, page: 1 })} className={`filter-chip${department === item ? " selected" : ""}`} aria-pressed={department === item}>
                {item}
                {item === department && result ? <span className="chip-count">{result.total}</span> : null}
              </button>
            ))}
          </div>
          <label className="sort-control"><span>Sort by</span><select value={sort} onChange={(e) => update({ sort: e.target.value, page: 1 })} aria-label="Sort jobs"><option value="newest">Most recent</option><option value="title">A to Z</option></select></label>
        </div>

        <div className="results-caption" aria-live="polite">
          <span>
            {state.kind === "loading" && "Loading positions…"}
            {state.kind === "error" && "Couldn’t load positions"}
            {result && (result.total ? `Showing ${firstResult}–${lastResult} of ${result.total} positions` : "No positions found")}
          </span>
        </div>

        <div className="job-list">
          {state.kind === "error" && (
            <div className="empty-state"><span className="empty-icon"><SearchIcon /></span><h2>We couldn’t load the job list</h2><p>{state.message}</p><button type="button" onClick={() => setReloadKey((k) => k + 1)}>Try again</button></div>
          )}
          {state.kind === "loading" && Array.from({ length: 3 }, (_, i) => <div className="job-card skeleton" key={i} aria-hidden="true" />)}
          {result?.data.map((job, index) => {
            const salary = salaryRange(job.salary_min, job.salary_max);
            return (
              <article className="job-card" key={job.id}>
                <div className={`job-icon icon-tone-${(index % 4) + 1}`}><BriefcaseIcon /></div>
                <div className="job-details">
                  <div className="job-title-line"><h2>{job.title}</h2><span className="job-posted">{timeAgo(job.published_at)}</span></div>
                  <div className="job-meta">
                    <span className="job-tag type-tag">{job.employment_type}</span>
                    <span className="job-tag department-tag">{job.department}</span>
                    <span className="job-tag">{job.work_setup}</span>
                    <span className="job-location"><PinIcon />{job.location}</span>
                    {salary && <span className="job-salary">{salary}</span>}
                  </div>
                </div>
                <Link className="view-button" href={`/jobs/${job.id}`} aria-label={`View ${job.title}`}>View job <span aria-hidden="true">↗</span></Link>
              </article>
            );
          })}
          {result && result.data.length === 0 && (
            <div className="empty-state"><span className="empty-icon"><SearchIcon /></span><h2>No matching positions</h2><p>Try another keyword or location, or choose a different department.</p><button type="button" onClick={clearFilters}>Clear filters</button></div>
          )}
        </div>

        {pageCount > 1 && (
          <nav className="pagination" aria-label="Job listing pages">
            <button className="page-arrow" type="button" aria-label="Previous page" disabled={page === 1} onClick={() => update({ page: page - 1 }, true)}>‹</button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`page-number${page === n ? " current" : ""}`} aria-label={`Page ${n}`} aria-current={page === n ? "page" : undefined} onClick={() => update({ page: n }, true)}>{n}</button>
            ))}
            <button className="page-arrow" type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => update({ page: page + 1 }, true)}>›</button>
          </nav>
        )}
      </section>
    </main>
  );
}
