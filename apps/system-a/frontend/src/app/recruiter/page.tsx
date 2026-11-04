"use client";

import type { JobPosting, JobStatus, Paginated } from "@bluetech/shared";
import { JOB_BOARD_ROUTES, JOB_STATUSES } from "@bluetech/shared";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { JobStatusBadge, LoadState, PageHeader } from "../components/portal";

export default function RecruiterDashboard() {
  const { request, account } = useAuth();
  const [status, setStatus] = useState<JobStatus | "">("");
  const [page, setPage] = useState(1);
  const jobs = useResource(
    () => request<Paginated<JobPosting>>(JOB_BOARD_ROUTES.recruiter.jobs, { query: { status, page, pageSize: 20 } }),
    [status, page],
  );
  const pageCount = jobs.data ? Math.ceil(jobs.data.total / jobs.data.pageSize) : 0;

  return (
    <main className="main-content portal-page">
      <PageHeader kicker={(account?.company_name ?? "RECRUITER").toUpperCase()} title="My job postings">
        <Link className="search-button" href="/recruiter/jobs/new">+ Post a job</Link>
      </PageHeader>

      <div className="filter-list" role="group" aria-label="Filter by status">
        {(["", ...JOB_STATUSES] as const).map((s) => (
          <button key={s || "all"} type="button" className={`filter-chip${status === s ? " selected" : ""}`} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>
            {s === "" ? "All" : <JobStatusBadgeText status={s} />}
          </button>
        ))}
      </div>

      <LoadState loading={jobs.loading && !jobs.data} error={jobs.error} onRetry={jobs.reload} />
      {jobs.data && (
        jobs.data.data.length === 0 ? (
          <div className="empty-state">
            <h2>{status ? "No jobs with this status" : "You haven’t posted any jobs yet"}</h2>
            <p>Draft a posting, then submit it for an admin to approve.</p>
            <Link className="search-button" href="/recruiter/jobs/new">Post a job</Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Job</th><th>Status</th><th>Created</th><th>Closes</th><th /></tr></thead>
              <tbody>
                {jobs.data.data.map((job) => (
                  <tr key={job.id}>
                    <td><Link href={`/recruiter/jobs/${job.id}`} className="row-title">{job.title}</Link><span className="row-sub">{job.department} · {job.location}</span></td>
                    <td><JobStatusBadge status={job.status} /></td>
                    <td>{formatDate(job.created_at)}</td>
                    <td>{formatDate(job.closes_at)}</td>
                    <td className="align-right"><Link className="text-link" href={`/recruiter/jobs/${job.id}`}>{job.status === "PUBLISHED" || job.status === "CLOSED" ? "Applicants →" : "Open →"}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      {pageCount > 1 && (
        <div className="pager">
          <button className="secondary-button small" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button className="secondary-button small" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </main>
  );
}

function JobStatusBadgeText({ status }: { status: JobStatus }) {
  return <>{{ DRAFT: "Drafts", PENDING_APPROVAL: "Awaiting approval", PUBLISHED: "Published", CLOSED: "Closed", REJECTED: "Changes requested" }[status]}</>;
}
