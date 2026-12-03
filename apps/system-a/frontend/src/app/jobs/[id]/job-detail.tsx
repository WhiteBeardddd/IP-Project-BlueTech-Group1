"use client";

import type { JobDetail, SubmitApplicationResponse } from "@bluetech/shared";
import {
  buildPath,
  JOB_BOARD_ROUTES,
  RESUME_FORM_FIELD,
  RESUME_MAX_BYTES,
  RESUME_MIME_TYPES,
} from "@bluetech/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, errorText } from "@/lib/api";
import { formatDate, salaryRange, timeAgo } from "@/lib/format";
import { BriefcaseIcon, CheckIcon, PinIcon } from "../../components/icons";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; job: JobDetail };

export default function JobDetailView({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    api<JobDetail>(buildPath(JOB_BOARD_ROUTES.publicJob, { id }), { signal: controller.signal })
      .then((job) => setState({ kind: "ready", job }))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) setState({ kind: "missing" });
        else setState({ kind: "error", message: errorText(err) });
      });
    return () => controller.abort();
  }, [id]);

  if (state.kind === "loading") return <main className="main-content"><p className="muted-note">Loading job…</p></main>;
  if (state.kind !== "ready") {
    return (
      <main className="main-content">
        <div className="empty-state">
          <h2>{state.kind === "missing" ? "This job is no longer open" : "We couldn’t load this job"}</h2>
          <p>{state.kind === "missing" ? "It may have been filled or closed. Take a look at our other openings." : state.message}</p>
          <Link className="search-button" href="/jobs">Browse open positions</Link>
        </div>
      </main>
    );
  }

  const { job } = state;
  const salary = salaryRange(job.salary_min, job.salary_max);
  return (
    <main className="main-content job-page">
      <Link className="back-link" href="/jobs">← All positions</Link>
      <div className="job-page-grid">
        <article className="job-article">
          <div className="intro-kicker"><span /> {job.company_name.toUpperCase() || "BLUETECH"} · {job.department.toUpperCase()}</div>
          <h1>{job.title}</h1>
          <div className="job-meta">
            <span className="job-tag type-tag">{job.employment_type}</span>
            <span className="job-tag department-tag">{job.department}</span>
            <span className="job-tag">{job.work_setup}</span>
            <span className="job-location"><PinIcon />{job.location}</span>
          </div>
          <dl className="fact-row">
            {salary && <div><dt>Salary</dt><dd>{salary} / month</dd></div>}
            <div><dt>Posted</dt><dd>{timeAgo(job.published_at)}</dd></div>
            {job.closes_at && <div><dt>Apply by</dt><dd>{formatDate(job.closes_at)}</dd></div>}
          </dl>
          <section className="prose">
            <h2>About the role</h2>
            {job.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          </section>
          {job.requirements.length > 0 && (
            <section className="prose">
              <h2>What we’re looking for</h2>
              <ul>{job.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </section>
          )}
        </article>
        <ApplyForm job={job} />
      </div>
    </main>
  );
}

const ACCEPT = ".pdf,.doc,.docx," + RESUME_MIME_TYPES.join(",");

function ApplyForm({ job }: { job: JobDetail }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [resume, setResume] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SubmitApplicationResponse | null>(null);

  function pickFile(file: File | undefined) {
    setFileError(null);
    setResume(null);
    if (!file) return;
    if (file.size > RESUME_MAX_BYTES) return setFileError(`Please choose a file under ${RESUME_MAX_BYTES / 1024 / 1024} MB.`);
    if (!(RESUME_MIME_TYPES as readonly string[]).includes(file.type) && !/\.(pdf|docx?)$/i.test(file.name)) {
      return setFileError("Please upload a PDF or Word document.");
    }
    setResume(file);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resume) return setFileError("Please attach your resume.");
    const form = new FormData(event.currentTarget);
    const body = new FormData();
    body.set("full_name", String(form.get("full_name") ?? ""));
    body.set("email", String(form.get("email") ?? ""));
    const contact = String(form.get("contact_number") ?? "").trim();
    if (contact) body.set("contact_number", contact);
    body.set(
      "answers",
      JSON.stringify(
        job.screening_questions
          .map((q) => ({ question_id: q.id, answer: (answers[q.id] ?? "").trim() }))
          .filter((a) => a.answer),
      ),
    );
    body.set(RESUME_FORM_FIELD, resume);

    setSubmitting(true);
    setError(null);
    try {
      setDone(await api<SubmitApplicationResponse>(buildPath(JOB_BOARD_ROUTES.apply, { id: job.id }), { body }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) return <ApplicationReceived job={job} result={done} />;

  return (
    <aside className="apply-card" aria-labelledby="apply-title">
      <div className="modal-icon"><BriefcaseIcon /></div>
      <h2 id="apply-title">Apply for this role</h2>
      <p className="muted-note">No account needed. We’ll give you a private link to follow your application.</p>
      <form className="form-stack" onSubmit={submit}>
        <label className="field"><span>Full name *</span><input name="full_name" required maxLength={200} autoComplete="name" /></label>
        <label className="field"><span>Email *</span><input name="email" type="email" required autoComplete="email" /></label>
        <label className="field"><span>Contact number</span><input name="contact_number" type="tel" maxLength={50} autoComplete="tel" placeholder="09xx xxx xxxx" /></label>
        {job.screening_questions.map((q) => (
          <label className="field" key={q.id}>
            <span>{q.prompt}{q.required ? " *" : ""}</span>
            <textarea rows={3} required={q.required} maxLength={5000} value={answers[q.id] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} />
          </label>
        ))}
        <label className="field">
          <span>Resume * <small>(PDF or Word, up to {RESUME_MAX_BYTES / 1024 / 1024} MB)</small></span>
          <input type="file" accept={ACCEPT} onChange={(e) => pickFile(e.target.files?.[0])} aria-invalid={!!fileError} />
          {fileError && <small className="field-error" role="alert">{fileError}</small>}
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="search-button wide" type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit application"}</button>
      </form>
    </aside>
  );
}

function ApplicationReceived({ job, result }: { job: JobDetail; result: SubmitApplicationResponse }) {
  const [copied, setCopied] = useState(false);
  const statusPath = new URL(result.status_url).pathname;

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.status_url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <aside className="apply-card success" aria-live="polite">
      <div className="modal-icon success-icon"><CheckIcon /></div>
      <h2>Application received</h2>
      <p>Thanks for applying for <strong>{job.title}</strong>. Your reference code is</p>
      <p className="reference-code">{result.reference_code}</p>
      <div className="notice">
        <strong>Save your status link.</strong> It’s the only way to check your application and respond to an offer, and it isn’t emailed yet.
      </div>
      <div className="copy-row">
        <input readOnly value={result.status_url} aria-label="Your status link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="secondary-button" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <Link className="search-button wide" href={statusPath}>View my application status</Link>
    </aside>
  );
}
