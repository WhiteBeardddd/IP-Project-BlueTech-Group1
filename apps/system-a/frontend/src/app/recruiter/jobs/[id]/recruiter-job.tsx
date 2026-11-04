"use client";

import type { ApplicationCard, ApplicationStatus, JobPosting, Paginated } from "@bluetech/shared";
import {
  APPLICATION_STATUS_LABELS,
  buildPath,
  CLOSED_OUTCOMES,
  JOB_BOARD_ROUTES,
  PIPELINE_STAGES,
} from "@bluetech/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, salaryRange, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import JobForm from "../../../components/job-form";
import { JobStatusBadge, LoadState, PageHeader } from "../../../components/portal";

export default function RecruiterJobView({ id }: { id: string }) {
  const { request } = useAuth();
  const router = useRouter();
  const job = useResource(() => request<JobPosting>(buildPath(JOB_BOARD_ROUTES.recruiter.job, { id })), [id]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function act(path: string, confirmText?: string, method: "POST" | "DELETE" = "POST") {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setActionError(null);
    try {
      if (method === "DELETE") {
        await request(path, { method });
        router.push("/recruiter");
      } else {
        job.setData(await request<JobPosting>(path, { method }));
      }
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (!job.data) {
    return <main className="main-content portal-page"><Link className="back-link" href="/recruiter">← My job postings</Link><LoadState loading={job.loading} error={job.error} onRetry={job.reload} /></main>;
  }

  const j = job.data;
  const editable = j.status === "DRAFT" || j.status === "REJECTED";
  const salary = salaryRange(j.salary_min, j.salary_max);

  return (
    <main className="main-content portal-page">
      <Link className="back-link" href="/recruiter">← My job postings</Link>
      <PageHeader kicker={`${j.department.toUpperCase()} · ${j.location.toUpperCase()}`} title={j.title}>
        <JobStatusBadge status={j.status} />
        {editable && !editing && <button className="secondary-button" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
        {editable && <button className="search-button" disabled={busy} onClick={() => act(buildPath(JOB_BOARD_ROUTES.recruiter.submitJob, { id }))}>Submit for approval</button>}
        {j.status === "PUBLISHED" && <button className="secondary-button" disabled={busy} onClick={() => act(buildPath(JOB_BOARD_ROUTES.recruiter.closeJob, { id }), "Close this job? It will stop accepting applications. Current applicants stay in your pipeline.")}>Close job</button>}
        {j.status === "DRAFT" && <button className="link-button danger" disabled={busy} onClick={() => act(buildPath(JOB_BOARD_ROUTES.recruiter.job, { id }), "Delete this draft permanently?", "DELETE")}>Delete draft</button>}
      </PageHeader>

      {actionError && <div className="notice error-notice" role="alert">{actionError}</div>}
      {j.status === "REJECTED" && j.moderation_note && (
        <div className="notice warning-notice"><strong>An admin requested changes:</strong> {j.moderation_note}<br />Edit the posting, then submit it again.</div>
      )}
      {j.status === "PENDING_APPROVAL" && <div className="notice">This posting is waiting for an admin to review it. You’ll be able to see applicants once it’s published.</div>}

      {editing ? (
        <JobForm
          initial={j}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            job.setData(await request<JobPosting>(buildPath(JOB_BOARD_ROUTES.recruiter.job, { id }), { method: "PATCH", body }));
            setEditing(false);
          }}
        />
      ) : (
        <details className="panel job-summary" open={editable}>
          <summary>Posting details</summary>
          <dl className="fact-grid">
            <div><dt>Type</dt><dd>{j.employment_type} · {j.work_setup}</dd></div>
            <div><dt>Salary</dt><dd>{salary ?? "Not shown"}</dd></div>
            <div><dt>Published</dt><dd>{formatDate(j.published_at)}</dd></div>
            <div><dt>Closes</dt><dd>{formatDate(j.closes_at)}</dd></div>
          </dl>
          <div className="prose">{j.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
          {j.screening_questions.length > 0 && (
            <>
              <h3 className="subheading">Screening questions</h3>
              <ol className="plain-list">{j.screening_questions.map((q) => <li key={q.id}>{q.prompt}{q.required && <span className="muted-note"> (required)</span>}</li>)}</ol>
            </>
          )}
        </details>
      )}

      {(j.status === "PUBLISHED" || j.status === "CLOSED") && <Pipeline jobId={id} />}
    </main>
  );
}

const COLUMNS: { key: string; label: string; statuses: ApplicationStatus[] }[] = [
  ...PIPELINE_STAGES.map((s) => ({ key: s, label: APPLICATION_STATUS_LABELS[s], statuses: [s] as ApplicationStatus[] })),
  { key: "closed", label: "Not selected / withdrawn", statuses: [...CLOSED_OUTCOMES] },
];

function Pipeline({ jobId }: { jobId: string }) {
  const { request } = useAuth();
  const apps = useResource(
    () => request<Paginated<ApplicationCard>>(JOB_BOARD_ROUTES.recruiter.applications, { query: { job_id: jobId, pageSize: 100 } }),
    [jobId],
  );

  return (
    <section className="pipeline-section" aria-labelledby="pipeline-title">
      <div className="panel-heading">
        <h2 id="pipeline-title">Applicants {apps.data && <span className="muted-note">({apps.data.total})</span>}</h2>
        <button className="secondary-button small" onClick={apps.reload} disabled={apps.loading}>Refresh</button>
      </div>
      <LoadState loading={apps.loading && !apps.data} error={apps.error} onRetry={apps.reload} />
      {apps.data && apps.data.total === 0 && <p className="muted-note">No applications yet.</p>}
      {apps.data && apps.data.total > 0 && (
        <div className="board">
          {COLUMNS.map((col) => {
            const cards = apps.data!.data.filter((a) => col.statuses.includes(a.status));
            return (
              <div className={`board-column${col.key === "closed" ? " closed" : ""}${col.key === "RECOMMENDED_FOR_HIRE" ? " hired" : ""}`} key={col.key}>
                <h3>{col.label}<span className="chip-count">{cards.length}</span></h3>
                {cards.map((a) => (
                  <Link className="board-card" key={a.id} href={`/recruiter/applications/${a.id}`}>
                    <strong>{a.full_name}</strong>
                    <span>{a.reference_code}</span>
                    <span className="muted-note">Updated {timeAgo(a.updated_at).toLowerCase()}</span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {apps.data && apps.data.total > apps.data.data.length && <p className="muted-note">Showing the {apps.data.data.length} most recently updated applicants.</p>}
    </section>
  );
}
