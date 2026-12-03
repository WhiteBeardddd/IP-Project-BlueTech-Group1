"use client";

import type {
  JobBoardAccount,
  JobPosting,
  JobStatus,
  ModerateJobDto,
  Paginated,
  RecruiterAccountStatus,
} from "@bluetech/shared";
import { buildPath, JOB_BOARD_ROUTES, JOB_STATUSES, RECRUITER_ACCOUNT_STATUSES } from "@bluetech/shared";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { AccountStatusBadge, JobStatusBadge, LoadState, PageHeader } from "../components/portal";

export default function AdminPage() {
  const [tab, setTab] = useState<"jobs" | "recruiters">("jobs");
  return (
    <main className="main-content portal-page">
      <PageHeader kicker="JOB BOARD ADMIN" title="Moderation" />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "jobs"} className={`tab${tab === "jobs" ? " active" : ""}`} onClick={() => setTab("jobs")}>Job postings</button>
        <button role="tab" aria-selected={tab === "recruiters"} className={`tab${tab === "recruiters" ? " active" : ""}`} onClick={() => setTab("recruiters")}>Recruiters</button>
      </div>
      {tab === "jobs" ? <JobModeration /> : <RecruiterModeration />}
    </main>
  );
}

function JobModeration() {
  const { request } = useAuth();
  const [status, setStatus] = useState<JobStatus | "">("PENDING_APPROVAL");
  const jobs = useResource(() => request<Paginated<JobPosting>>(JOB_BOARD_ROUTES.admin.jobs, { query: { status, pageSize: 50 } }), [status]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function moderate(job: JobPosting, decision: ModerateJobDto["status"]) {
    let note: string | undefined;
    if (decision === "REJECTED") {
      const input = window.prompt(job.status === "PUBLISHED" ? "Why is this posting being taken down? The recruiter will see this." : "What should the recruiter change? They will see this.");
      if (!input?.trim()) return;
      note = input.trim();
    } else if (decision === "CLOSED" && !window.confirm(`Close “${job.title}”? It stops accepting applications.`)) {
      return;
    }
    setError(null);
    try {
      await request(buildPath(JOB_BOARD_ROUTES.admin.moderateJob, { id: job.id }), { method: "PATCH", body: { status: decision, moderation_note: note } });
      jobs.reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="filter-list" role="group" aria-label="Filter by status">
        {(["", ...JOB_STATUSES] as const).map((s) => (
          <button key={s || "all"} type="button" className={`filter-chip${status === s ? " selected" : ""}`} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {s === "" ? "All" : s === "PENDING_APPROVAL" ? "Awaiting approval" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
      {error && <div className="notice error-notice" role="alert">{error}</div>}
      <LoadState loading={jobs.loading && !jobs.data} error={jobs.error} onRetry={jobs.reload} />
      {jobs.data?.data.length === 0 && <p className="muted-note">{status === "PENDING_APPROVAL" ? "Nothing waiting for review." : "No postings."}</p>}
      <div className="moderation-list">
        {jobs.data?.data.map((job) => (
          <article className="panel moderation-item" key={job.id}>
            <div className="panel-heading">
              <div>
                <h2 className="panel-title">{job.title}</h2>
                <p className="muted-note">{job.department} · {job.location} · {job.employment_type} · created {formatDate(job.created_at)}</p>
              </div>
              <JobStatusBadge status={job.status} />
            </div>
            {job.moderation_note && <p className="notice warning-notice">Note to recruiter: {job.moderation_note}</p>}
            <button type="button" className="link-button" onClick={() => setOpen(open === job.id ? null : job.id)}>{open === job.id ? "Hide posting" : "Read posting"}</button>
            {open === job.id && (
              <div className="prose">
                {job.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
                {job.requirements.length > 0 && <ul>{job.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>}
              </div>
            )}
            <div className="button-row">
              {job.status === "PENDING_APPROVAL" && <button className="search-button small" onClick={() => moderate(job, "PUBLISHED")}>Approve &amp; publish</button>}
              {job.status === "PENDING_APPROVAL" && <button className="secondary-button small" onClick={() => moderate(job, "REJECTED")}>Request changes</button>}
              {job.status === "PUBLISHED" && <button className="secondary-button small" onClick={() => moderate(job, "CLOSED")}>Close</button>}
              {job.status === "PUBLISHED" && <button className="secondary-button small danger" onClick={() => moderate(job, "REJECTED")}>Take down</button>}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function RecruiterModeration() {
  const { request } = useAuth();
  const [status, setStatus] = useState<RecruiterAccountStatus | "">("PENDING");
  const recruiters = useResource(() => request<Paginated<JobBoardAccount>>(JOB_BOARD_ROUTES.admin.recruiters, { query: { status, pageSize: 50 } }), [status]);
  const [error, setError] = useState<string | null>(null);

  async function setAccountStatus(account: JobBoardAccount, next: RecruiterAccountStatus) {
    if (next === "SUSPENDED" && !window.confirm(`Suspend ${account.full_name}? They’ll be signed out and can’t manage jobs until reactivated.`)) return;
    setError(null);
    try {
      await request(buildPath(JOB_BOARD_ROUTES.admin.moderateRecruiter, { id: account.id }), { method: "PATCH", body: { status: next } });
      recruiters.reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="filter-list" role="group" aria-label="Filter by status">
        {(["", ...RECRUITER_ACCOUNT_STATUSES] as const).map((s) => (
          <button key={s || "all"} type="button" className={`filter-chip${status === s ? " selected" : ""}`} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {s === "" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
      {error && <div className="notice error-notice" role="alert">{error}</div>}
      <LoadState loading={recruiters.loading && !recruiters.data} error={recruiters.error} onRetry={recruiters.reload} />
      {recruiters.data?.data.length === 0 && <p className="muted-note">{status === "PENDING" ? "No accounts waiting for approval." : "No recruiters."}</p>}
      {!!recruiters.data?.data.length && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Recruiter</th><th>Company</th><th>Status</th><th>Registered</th><th /></tr></thead>
            <tbody>
              {recruiters.data.data.map((r) => (
                <tr key={r.id}>
                  <td><span className="row-title">{r.full_name}</span><span className="row-sub">{r.email}</span></td>
                  <td>{r.company_name}</td>
                  <td><AccountStatusBadge status={r.status} /></td>
                  <td>{formatDate(r.created_at)}</td>
                  <td className="align-right">
                    {r.status !== "ACTIVE" && <button className="search-button small" onClick={() => setAccountStatus(r, "ACTIVE")}>{r.status === "PENDING" ? "Approve" : "Reactivate"}</button>}
                    {r.status === "ACTIVE" && <button className="secondary-button small danger" onClick={() => setAccountStatus(r, "SUSPENDED")}>Suspend</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
