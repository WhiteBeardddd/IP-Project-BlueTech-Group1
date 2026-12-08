"use client";

import { ArrowLeft, Buildings, CalendarBlank, CheckCircle, Clock, FileArrowUp, MapPin, UsersThree } from "@phosphor-icons/react";
import type { MyApplication, MyApplicationDetail, PublicJobDetail, ScreeningAnswer } from "@bluetech/shared";
import { buildPath, JOB_BOARD_ROUTES, MAX_APPLICATION_SUBMISSIONS, RESUME_FORM_FIELD, RESUME_MAX_BYTES, RESUME_MIME_TYPES } from "@bluetech/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, salaryRange, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, EmptyState, LoadError, StaleNotice, StatusPill } from "../../components/ui";

type JobView = PublicJobDetail & { stale: boolean };

export default function JobDetailView({ id }: { id: string }) {
  const { account, ready, request } = useAuth();
  const job = useResource<JobView | null>(
    () => api<JobView>(buildPath(JOB_BOARD_ROUTES.job, { id })).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
    [id],
  );
  const isApplicant = account?.role === "APPLICANT";
  const mine = useResource(() => (isApplicant ? request<MyApplication[]>(JOB_BOARD_ROUTES.me.applications) : Promise.resolve([])), [isApplicant]);
  const previous = mine.data?.find((a) => a.job_id === id);
  const withdrawnId = previous?.status === "WITHDRAWN" ? previous.id : null;
  const history = useResource(() => withdrawnId ? request<MyApplicationDetail>(buildPath(JOB_BOARD_ROUTES.me.application, { id: withdrawnId })) : Promise.resolve(null), [withdrawnId]);
  const submissions = Math.max(1, history.data?.live?.timeline.filter((event) => event.status === "APPLIED").length ?? 1);
  const limitReached = !!withdrawnId && submissions >= MAX_APPLICATION_SUBMISSIONS;
  const [applying, setApplying] = useState(false);

  if (job.error) return <main className="page container"><LoadError error={job.error} onRetry={job.reload} /></main>;
  if (job.loading && !job.data) return <main className="page container"><div className="skeleton-block tall" aria-label="Loading" /></main>;
  const j = job.data;
  if (!j) {
    return (
      <main className="page container">
        <EmptyState title="This role isn’t open anymore" action={<Link className="btn btn-primary" href="/jobs">See open roles</Link>}>
          It may have been filled or closed by the hiring team.
        </EmptyState>
      </main>
    );
  }

  const pay = salaryRange(j.salary_min, j.salary_max);
  const existing = mine.data?.find((a) => a.job_id === j.id && a.status !== "WITHDRAWN");
  const next = `/jobs/${j.id}`;

  return (
    <main className="page container public-job-detail">
      <Link className="back-link" href="/jobs"><ArrowLeft size={16} aria-hidden="true" /> All roles</Link>
      {j.stale && <StaleNotice what="This posting" />}

      <div className="detail-grid">
        <article className="detail-main">
          <header className="detail-head">
            <div className="job-company"><span className="job-company-mark" aria-hidden="true">B</span><span>BlueTech<span className="job-company-team">{j.department}</span></span></div>
            <h1>{j.title}</h1>
            <div className="job-meta lg">
              <span><Buildings size={17} aria-hidden="true" />{j.department}</span>
              <span><MapPin size={17} aria-hidden="true" />{j.location}, {j.work_setup}</span>
              <span><Clock size={17} aria-hidden="true" />{j.employment_type}</span>
            </div>
          </header>

          {j.summary && <p className="detail-summary">{j.summary}</p>}
          <div className="prose">
            {j.description.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
          </div>
          {j.responsibilities.length > 0 && (
            <section className="detail-section">
              <h2>What you’ll do</h2>
              <ul className="check-list">{j.responsibilities.map((r) => <li key={r}><CheckCircle size={18} weight="fill" aria-hidden="true" />{r}</li>)}</ul>
            </section>
          )}
          {j.requirements.length > 0 && (
            <section className="detail-section">
              <h2>What we’re looking for</h2>
              <ul className="check-list">{j.requirements.map((r) => <li key={r}><CheckCircle size={18} aria-hidden="true" />{r}</li>)}</ul>
            </section>
          )}

          {applying && isApplicant && !existing && !limitReached && <ApplyForm job={j} onCancel={() => setApplying(false)} />}
        </article>

        <aside className="detail-side">
          <div className="side-card">
            <h2 className="role-overview-heading">Role overview</h2>
            {!pay && <p className="side-note">Salary details are not listed for this role.</p>}
            {pay && <p className="side-pay">{pay}<small> per month</small></p>}
            <dl className="side-facts">
              <div><dt><UsersThree size={16} aria-hidden="true" />Openings</dt><dd>{j.openings}</dd></div>
              <div><dt><MapPin size={16} aria-hidden="true" />Work setup</dt><dd>{j.work_setup}</dd></div>
              <div><dt><Clock size={16} aria-hidden="true" />Type</dt><dd>{j.employment_type}</dd></div>
              <div><dt><CalendarBlank size={16} aria-hidden="true" />Posted</dt><dd>{j.published_at ? timeAgo(j.published_at) : "-"}</dd></div>
              {j.closes_at && <div><dt><CalendarBlank size={16} aria-hidden="true" />Apply by</dt><dd>{formatDate(j.closes_at)}</dd></div>}
            </dl>

            {!ready ? null : !account ? (
              <div className="side-cta">
                <Link className="btn btn-primary btn-block" href={`/login?next=${encodeURIComponent(next)}`}>Sign in to apply</Link>
                <p>New here? <Link className="text-link" href={`/register?next=${encodeURIComponent(next)}`}>Create an account</Link> in under a minute.</p>
              </div>
            ) : !isApplicant ? (
              <p className="side-note">You’re signed in as a portal admin. Applicants apply with their own account.</p>
            ) : existing ? (
              <div className="side-cta">
                <p className="side-applied">You applied {timeAgo(existing.created_at)}.</p>
                <StatusPill status={existing.status} />
                <Link className="btn btn-block" href={`/applications/${existing.id}`}>View your application</Link>
              </div>
            ) : (
              <div className="side-cta">
                <button className="btn btn-primary btn-block" disabled={applying || limitReached || (!!withdrawnId && history.loading)} onClick={() => { setApplying(true); requestAnimationFrame(() => document.getElementById("apply")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>
                  {limitReached ? "Application limit reached" : applying ? "Fill in the form below" : withdrawnId ? "Apply again" : "Apply for this role"}
                </button>
                {withdrawnId && <p>{limitReached ? `You have used all ${MAX_APPLICATION_SUBMISSIONS} submissions for this job.` : `You can submit up to ${MAX_APPLICATION_SUBMISSIONS} times, including your first application. ${submissions} used. Reapplying keeps your reference and timeline.`}</p>}
                {j.screening_questions.length > 0 && <p>Includes {j.screening_questions.length} short {j.screening_questions.length === 1 ? "question" : "questions"}.</p>}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

const ACCEPT = ".pdf,.doc,.docx";

function ApplyForm({ job, onCancel }: { job: PublicJobDetail; onCancel: () => void }) {
  const { account, request } = useAuth();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(f: File | null) {
    setError(null);
    if (!f) return setFile(null);
    if (!(RESUME_MIME_TYPES as readonly string[]).includes(f.type)) return setError("Upload your résumé as a PDF or Word document.");
    if (f.size > RESUME_MAX_BYTES) return setError(`That file is ${(f.size / 1024 / 1024).toFixed(1)} MB. The limit is ${RESUME_MAX_BYTES / 1024 / 1024} MB.`);
    setFile(f);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return setError("Attach your résumé to continue.");
    const f = new FormData(e.currentTarget);
    const answers: ScreeningAnswer[] = job.screening_questions.map((q) => ({ question_id: q.id, answer: String(f.get(`q-${q.id}`) ?? "").trim() }));
    const body = new FormData();
    body.set(RESUME_FORM_FIELD, file);
    body.set("answers", JSON.stringify(answers));
    const contact = String(f.get("contact_number") ?? "").trim();
    const cover = String(f.get("cover_letter") ?? "").trim();
    if (contact) body.set("contact_number", contact);
    if (cover) body.set("cover_letter", cover);

    setBusy(true);
    setError(null);
    try {
      const created = await request<MyApplicationDetail>(buildPath(JOB_BOARD_ROUTES.apply, { id: job.id }), { body });
      router.push(`/applications/${created.id}?applied=1`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <section id="apply" className="apply-card">
      <h2>Apply for {job.title}</h2>
      <p className="section-lede">We’ll send this to the hiring team with your name and email ({account?.email}).</p>
      <form className="form" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}

        <div className="field">
          <span className="label" id="resume-label">Résumé</span>
          <label className={`dropzone${file ? " has-file" : ""}`}>
            <input type="file" accept={ACCEPT} aria-labelledby="resume-label" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            <FileArrowUp size={24} aria-hidden="true" />
            {file ? <span><strong>{file.name}</strong> ({(file.size / 1024).toFixed(0)} KB). Choose another to replace it.</span> : <span><strong>Choose a file</strong> or drop it here. PDF or Word, up to 5 MB.</span>}
          </label>
        </div>

        <label className="field">
          <span className="label">Mobile number</span>
          <input name="contact_number" type="tel" autoComplete="tel" defaultValue={account?.contact_number ?? ""} placeholder="09XX XXX XXXX" />
        </label>

        {job.screening_questions.map((q) => (
          <label key={q.id} className="field">
            <span className="label">{q.prompt}{!q.required && <span className="optional"> (optional)</span>}</span>
            <textarea name={`q-${q.id}`} rows={3} required={q.required} maxLength={2000} />
          </label>
        ))}

        <label className="field">
          <span className="label">Cover letter <span className="optional">(optional)</span></span>
          <textarea name="cover_letter" rows={6} maxLength={5000} placeholder="Why this role, and what you’d bring to it" />
        </label>

        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Submit application"}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
