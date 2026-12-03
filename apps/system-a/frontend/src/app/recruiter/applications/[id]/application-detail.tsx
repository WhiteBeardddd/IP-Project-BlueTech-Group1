"use client";

import type { Application, HrmsSync, JobPosting } from "@bluetech/shared";
import { APPLICATION_STATUS_LABELS, buildPath, isClosed, JOB_BOARD_ROUTES, nextStage } from "@bluetech/shared";
import Link from "next/link";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, money } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { ApplicationStatusBadge, HrmsSyncBadge, LoadState, PageHeader } from "../../../components/portal";

export default function ApplicationDetailView({ id }: { id: string }) {
  const { request } = useAuth();
  const app = useResource(() => request<Application>(buildPath(JOB_BOARD_ROUTES.recruiter.application, { id })), [id]);
  // The job supplies question prompts for the answers.
  const jobId = app.data?.job_id;
  const job = useResource(
    () => (jobId ? request<JobPosting>(buildPath(JOB_BOARD_ROUTES.recruiter.job, { id: jobId })) : null),
    [jobId],
  );

  if (!app.data) {
    return <main className="main-content portal-page"><Link className="back-link" href="/recruiter">← My job postings</Link><LoadState loading={app.loading} error={app.error} onRetry={app.reload} /></main>;
  }

  const a = app.data;
  const prompts = new Map(job.data?.screening_questions.map((q) => [q.id, q.prompt]));

  return (
    <main className="main-content portal-page">
      <Link className="back-link" href={`/recruiter/jobs/${a.job_id}`}>← {job.data?.title ?? "Job"} applicants</Link>
      <PageHeader kicker={a.reference_code} title={a.full_name}>
        <ApplicationStatusBadge status={a.status} />
      </PageHeader>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="panel">
            <h2 className="panel-title">Applicant</h2>
            <dl className="fact-grid">
              <div><dt>Email</dt><dd><a href={`mailto:${a.email}`}>{a.email}</a></dd></div>
              <div><dt>Contact number</dt><dd>{a.contact_number ?? "—"}</dd></div>
              <div><dt>Applied</dt><dd>{formatDateTime(a.created_at)}</dd></div>
              <div><dt>Resume</dt><dd><a href={a.resume_url} target="_blank" rel="noopener noreferrer">Open resume ↗</a> <small className="muted-note">(link expires in 10 min)</small></dd></div>
            </dl>
          </section>

          {a.answers.length > 0 && (
            <section className="panel">
              <h2 className="panel-title">Screening answers</h2>
              <dl className="answers">
                {a.answers.map((ans) => (
                  <div key={ans.question_id}><dt>{prompts.get(ans.question_id) ?? ans.question_id}</dt><dd>{ans.answer}</dd></div>
                ))}
              </dl>
            </section>
          )}

          <section className="panel">
            <h2 className="panel-title">History</h2>
            <ol className="timeline">
              {[...a.stage_history].reverse().map((h, i) => (
                <li key={i}>
                  <strong>{APPLICATION_STATUS_LABELS[h.to]}</strong>
                  <span className="muted-note">{formatDateTime(h.changed_at)}{h.changed_by === null && h.from !== null ? " · by applicant" : ""}</span>
                  {h.note && <p>{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="detail-side">
          <StageActions app={a} onChange={app.setData} />
          {a.status === "OFFER" && <OfferPanel app={a} onChange={app.setData} />}
          {a.offer && a.status !== "OFFER" && (
            <section className="panel">
              <h2 className="panel-title">Offer</h2>
              <OfferFacts offer={a.offer} />
            </section>
          )}
          {a.status === "RECOMMENDED_FOR_HIRE" && <HrmsPanel app={a} onChange={(hrms_sync) => app.setData({ ...a, hrms_sync })} />}
        </aside>
      </div>
    </main>
  );
}

function StageActions({ app, onChange }: { app: Application; onChange: (a: Application) => void }) {
  const { request } = useAuth();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isClosed(app.status) || app.status === "RECOMMENDED_FOR_HIRE") return null;
  const next = nextStage(app.status);
  // Moving past Offer happens when the applicant accepts.
  const canAdvance = next && next !== "RECOMMENDED_FOR_HIRE";

  async function move(to: Application["status"], confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await request<Application>(buildPath(JOB_BOARD_ROUTES.recruiter.moveStage, { id: app.id }), { method: "PATCH", body: { to, note: note.trim() || undefined } }));
      setNote("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2 className="panel-title">Move this applicant</h2>
      <label className="field"><span>Note <small>(optional, internal)</small></span><textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="stack-buttons">
        {canAdvance && <button className="search-button wide" disabled={busy} onClick={() => move(next)}>Move to {APPLICATION_STATUS_LABELS[next]} →</button>}
        {app.status === "OFFER" && <p className="muted-note">Once the applicant accepts the offer from their status link, they’re recommended for hire and sent to HR automatically.</p>}
        <button className="secondary-button danger wide" disabled={busy} onClick={() => move("REJECTED", `Reject ${app.full_name}? The applicant will see “Not Selected” on their status page.`)}>Reject applicant</button>
      </div>
    </section>
  );
}

function OfferFacts({ offer }: { offer: NonNullable<Application["offer"]> }) {
  return (
    <dl className="fact-grid">
      <div><dt>Basic salary</dt><dd>{money(offer.basic_salary)}</dd></div>
      <div><dt>Allowance</dt><dd>{money(offer.allowance)}</dd></div>
      <div><dt>Start date</dt><dd>{formatDate(offer.start_date)}</dd></div>
      <div><dt>Status</dt><dd>{offer.status === "PENDING" ? "Awaiting applicant" : offer.status === "ACCEPTED" ? `Accepted ${formatDate(offer.responded_at)}` : `Declined ${formatDate(offer.responded_at)}`}</dd></div>
    </dl>
  );
}

function OfferPanel({ app, onChange }: { app: Application; onChange: (a: Application) => void }) {
  const { request } = useAuth();
  const [editing, setEditing] = useState(!app.offer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      onChange(
        await request<Application>(buildPath(JOB_BOARD_ROUTES.recruiter.extendOffer, { id: app.id }), {
          body: {
            basic_salary: Number(f.get("basic_salary")),
            allowance: Number(f.get("allowance") || 0),
            start_date: String(f.get("start_date") || "") || undefined,
          },
        }),
      );
      setEditing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2 className="panel-title">Offer</h2>
      {app.offer && !editing ? (
        <>
          <OfferFacts offer={app.offer} />
          {app.offer.status === "PENDING" && <button className="secondary-button small" onClick={() => setEditing(true)}>Revise offer</button>}
        </>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <label className="field"><span>Basic salary / month (₱) *</span><input name="basic_salary" type="number" min={0} step="0.01" required defaultValue={app.offer?.basic_salary} /></label>
          <label className="field"><span>Allowance / month (₱)</span><input name="allowance" type="number" min={0} step="0.01" defaultValue={app.offer?.allowance ?? 0} /></label>
          <label className="field"><span>Start date</span><input name="start_date" type="date" defaultValue={app.offer?.start_date ?? ""} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="button-row">
            <button className="search-button" disabled={busy}>{busy ? "Sending…" : app.offer ? "Update offer" : "Send offer"}</button>
            {app.offer && <button type="button" className="secondary-button" onClick={() => setEditing(false)}>Cancel</button>}
          </div>
          <p className="muted-note">The applicant sees the offer on their status page and can accept or decline it there.</p>
        </form>
      )}
    </section>
  );
}

function HrmsPanel({ app, onChange }: { app: Application; onChange: (s: HrmsSync) => void }) {
  const { request } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sync = app.hrms_sync;

  async function resend() {
    setBusy(true);
    setError(null);
    try {
      onChange(await request<HrmsSync>(buildPath(JOB_BOARD_ROUTES.recruiter.resendToHrms, { id: app.id }), { method: "POST" }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading"><h2 className="panel-title">Hand-off to HR</h2><HrmsSyncBadge status={sync.status} /></div>
      {sync.status === "SENT" && <p>Received by the HRMS as a candidate pending HR Manager review.</p>}
      {sync.status === "NOT_SENT" && <p className="muted-note">Queued. It’s sent automatically within a few seconds.</p>}
      {sync.status === "FAILED" && (
        <>
          <p className="muted-note">Attempt {sync.attempts}{sync.last_attempt_at ? ` at ${formatDateTime(sync.last_attempt_at)}` : ""}. Failed sends are retried automatically for a while.</p>
          {sync.last_error && <pre className="error-detail">{sync.last_error}</pre>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="secondary-button" disabled={busy} onClick={resend}>{busy ? "Sending…" : "Retry now"}</button>
        </>
      )}
    </section>
  );
}
