"use client";

import type { ApplicationDetail, ApplicationNote, ApplicationStatus, HireResult } from "@bluetech/shared";
import {
  APPLICATION_STATUS_LABELS,
  buildPath,
  canExtendOffer,
  canHire,
  canMoveTo,
  EMPLOYMENT_STATUSES,
  HRMS_ROUTES,
  isFinal,
  nextStage,
  PIPELINE_STAGES,
  SCHEDULED_STAGES,
} from "@bluetech/shared";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Drawer, Facts, LoadState, Modal, OfferBadge, Section, StageBadge, Stars } from "@/components/ui";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, money, todayISO, toLocalInput } from "@/lib/format";
import { useDepartments } from "@/lib/use-departments";
import { useResource } from "@/lib/use-resource";

type Action = { kind: "move"; to: ApplicationStatus } | { kind: "offer" } | { kind: "hire" };

export default function ApplicationDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { request, can } = useAuth();
  const detail = useResource(() => request<ApplicationDetail>(buildPath(HRMS_ROUTES.application, { id })), [id]);
  const [action, setAction] = useState<Action | null>(null);
  const [hired, setHired] = useState<HireResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const a = detail.data;
  const updated = (next: ApplicationDetail) => {
    detail.setData(next);
    onChanged();
  };

  async function rate(rating: number | null) {
    if (!a) return;
    try {
      updated(await request<ApplicationDetail>(buildPath(HRMS_ROUTES.applicationRating, { id }), { method: "PUT", body: { rating } }));
    } catch (err) {
      setError(errorText(err));
    }
  }

  const next = a ? nextStage(a.status) : null;
  const laterStages = a ? PIPELINE_STAGES.filter((s) => canMoveTo(a.status, s)) : [];
  const canAdvance = !!next && canMoveTo(a!.status, next);

  return (
    <Drawer
      title={a?.full_name ?? "Applicant"}
      subtitle={a && <><StageBadge status={a.status} />{a.offer_status && <OfferBadge status={a.offer_status} />}<span className="mono">{a.reference_code}</span></>}
      onClose={onClose}
      footer={a && !isFinal(a.status) && (
        <>
          <button type="button" className="btn btn-danger-ghost" onClick={() => setAction({ kind: "move", to: "REJECTED" })}>Reject</button>
          <div className="actions">
            {laterStages.length > 1 && (
              <select className="input input-sm" value="" aria-label="Move to stage" onChange={(e) => e.target.value && setAction({ kind: "move", to: e.target.value as ApplicationStatus })}>
                <option value="">Skip to…</option>
                {laterStages.slice(1).map((s) => <option key={s} value={s}>{APPLICATION_STATUS_LABELS[s]}</option>)}
              </select>
            )}
            {canExtendOffer(a.status, a.offer_status) && (
              <button type="button" className={`btn${a.status === "FINAL_INTERVIEW" || a.status === "OFFER" ? " btn-primary" : ""}`} onClick={() => setAction({ kind: "offer" })}>{a.status === "OFFER" ? "Revise offer" : "Extend offer"}</button>
            )}
            {canHire(a.status, a.offer_status) && can("hireApplicants") && (
              <button type="button" className="btn btn-primary" onClick={() => setAction({ kind: "hire" })}>Hire</button>
            )}
            {canAdvance && a.status !== "FINAL_INTERVIEW" && (
              <button type="button" className="btn btn-primary" onClick={() => setAction({ kind: "move", to: next! })}>Move to {APPLICATION_STATUS_LABELS[next!]}</button>
            )}
          </div>
        </>
      )}
    >
      <LoadState loading={detail.loading && !a} error={detail.error} onRetry={detail.reload} />
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {hired && <HiredNotice result={hired} />}
      {a && (
        <>
          {a.status === "OFFER" && a.offer_status === "PENDING" && (
            <div className="alert alert-warning">Waiting for {a.full_name.split(" ")[0]} to accept or decline the offer on the Job Board.</div>
          )}
          {a.status === "OFFER" && a.offer_status === "ACCEPTED" && !can("hireApplicants") && (
            <div className="alert alert-success">Offer accepted. An HR Manager can now complete the hire.</div>
          )}
          {a.status === "HIRED" && a.employee && (
            <div className="alert alert-success">Hired as <Link href={`/employees?open=${a.employee.id}`}>{a.employee.employee_id}</Link>. Onboarding is under <Link href={`/onboarding?employee=${a.employee.id}`}>Onboarding</Link>.</div>
          )}

          <Section title="Application">
            <Facts items={[
              ["Job", a.job.title],
              ["Department", a.job.department],
              ["Email", <a key="e" href={`mailto:${a.email}`}>{a.email}</a>],
              ["Contact", a.contact_number],
              ["Applied", formatDateTime(a.created_at)],
              ["Résumé", a.resume_url ? <a key="r" href={a.resume_url} target="_blank" rel="noreferrer">Open résumé ↗</a> : "—"],
              ["Rating", <Stars key="s" value={a.rating} onChange={rate} />],
              ...(a.next_step_at ? [["Next step", `${formatDateTime(a.next_step_at)}${a.next_step_location ? ` · ${a.next_step_location}` : ""}`] as [string, string]] : []),
            ]} />
          </Section>

          {a.offer_basic_salary !== null && (
            <Section title="Offer">
              <Facts items={[
                ["Basic salary", money(a.offer_basic_salary)],
                ["Allowance", money(a.offer_allowance)],
                ["Start date", formatDate(a.offer_start_date)],
                ["Status", a.offer_status ? <OfferBadge key="o" status={a.offer_status} /> : "—"],
              ]} />
            </Section>
          )}

          {a.cover_letter && <Section title="Cover letter"><p className="note">{a.cover_letter}</p></Section>}

          {a.answers.length > 0 && (
            <Section title="Screening answers">
              <dl className="answers">
                {a.answers.map((ans) => (
                  <div key={ans.question_id}>
                    <dt>{a.job.screening_questions.find((q) => q.id === ans.question_id)?.prompt ?? "Question"}</dt>
                    <dd>{ans.answer || <span className="muted">No answer</span>}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}

          <Notes app={a} onAdded={(note) => detail.setData({ ...a, notes: [...a.notes, note] })} />

          <Section title="History">
            <ol className="timeline">
              {[...a.events].reverse().map((ev) => (
                <li key={ev.id}>
                  <span className="timeline-dot" aria-hidden="true" />
                  <div>
                    <strong>{ev.from_status ? `${APPLICATION_STATUS_LABELS[ev.from_status]} → ${APPLICATION_STATUS_LABELS[ev.to_status]}` : "Applied"}</strong>
                    <span className="muted"> · {ev.actor === "APPLICANT" ? "by applicant" : ev.actor === "SYSTEM" ? "system" : (ev.changed_by_email ?? "HR")} · {formatDateTime(ev.created_at)}</span>
                    {ev.note && <p className="note">{ev.note}{!ev.visible_to_applicant && <span className="badge badge-muted internal">Internal</span>}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        </>
      )}

      {a && action?.kind === "move" && (
        <MoveDialog app={a} to={action.to} onClose={() => setAction(null)} onDone={(d) => { updated(d); setAction(null); }} />
      )}
      {a && action?.kind === "offer" && (
        <OfferDialog app={a} onClose={() => setAction(null)} onDone={(d) => { updated(d); setAction(null); }} />
      )}
      {a && action?.kind === "hire" && (
        <HireDialog app={a} onClose={() => setAction(null)} onDone={(r) => { setHired(r); updated(r.application); setAction(null); }} />
      )}
    </Drawer>
  );
}

function MoveDialog({ app, to, onClose, onDone }: { app: ApplicationDetail; to: ApplicationStatus; onClose: () => void; onDone: (d: ApplicationDetail) => void }) {
  const { request } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scheduled = SCHEDULED_STAGES.includes(to);
  const rejecting = to === "REJECTED";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const when = String(f.get("next_step_at") ?? "");
    setBusy(true);
    setError(null);
    try {
      onDone(await request<ApplicationDetail>(buildPath(HRMS_ROUTES.applicationStage, { id: app.id }), {
        body: {
          to,
          note: String(f.get("note") ?? "").trim() || undefined,
          internal: f.get("internal") === "on",
          ...(scheduled ? { next_step_at: when ? new Date(when).toISOString() : null, next_step_location: String(f.get("location") ?? "").trim() || null } : {}),
        },
      }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={rejecting ? `Reject ${app.full_name}?` : `Move to ${APPLICATION_STATUS_LABELS[to]}`}
      onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="move-form" className={`btn ${rejecting ? "btn-danger" : "btn-primary"}`} disabled={busy}>{busy ? "Saving…" : rejecting ? "Reject applicant" : "Move"}</button></>}
    >
      <form id="move-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {scheduled && (
          <div className="form-row">
            <label className="field"><span>Date & time</span><input name="next_step_at" type="datetime-local" defaultValue={toLocalInput(app.next_step_at)} /></label>
            <label className="field"><span>Where</span><input name="location" placeholder="Makati office, or a video link" defaultValue={app.next_step_location ?? ""} /></label>
          </div>
        )}
        <label className="field">
          <span>{rejecting ? "Message to the applicant" : "Note"}</span>
          <textarea name="note" rows={3} maxLength={2000} placeholder={rejecting ? "Thank you for your interest…" : "What should they prepare?"} />
        </label>
        <label className="check"><input type="checkbox" name="internal" /> Internal note: don’t show it to the applicant</label>
        <p className="muted small">The applicant sees the new status on the Job Board{" "}and gets an email, via the HRMS → Job Board webhook.</p>
      </form>
    </Modal>
  );
}

function OfferDialog({ app, onClose, onDone }: { app: ApplicationDetail; onClose: () => void; onDone: (d: ApplicationDetail) => void }) {
  const { request } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      onDone(await request<ApplicationDetail>(buildPath(HRMS_ROUTES.applicationOffer, { id: app.id }), {
        body: {
          basic_salary: Number(f.get("basic_salary")),
          allowance: Number(f.get("allowance") || 0),
          start_date: String(f.get("start_date") || "") || null,
          note: String(f.get("note") ?? "").trim() || undefined,
        },
      }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Offer for ${app.full_name}`}
      onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="offer-form" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send offer"}</button></>}
    >
      <form id="offer-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-row">
          <label className="field"><span>Basic salary (₱/mo)</span><input name="basic_salary" type="number" min={0} step="0.01" required defaultValue={app.offer_basic_salary ?? ""} /></label>
          <label className="field"><span>Allowance (₱/mo)</span><input name="allowance" type="number" min={0} step="0.01" defaultValue={app.offer_allowance ?? 0} /></label>
        </div>
        <label className="field"><span>Start date</span><input name="start_date" type="date" min={todayISO()} defaultValue={app.offer_start_date ?? ""} /></label>
        <label className="field"><span>Message</span><textarea name="note" rows={3} maxLength={2000} placeholder="We’re delighted to offer you…" /></label>
        <p className="muted small">The applicant accepts or declines on the Job Board. You can hire them once they accept.</p>
      </form>
    </Modal>
  );
}

function HireDialog({ app, onClose, onDone }: { app: ApplicationDetail; onClose: () => void; onDone: (r: HireResult) => void }) {
  const { request } = useAuth();
  const departments = useDepartments();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      onDone(await request<HireResult>(buildPath(HRMS_ROUTES.applicationHire, { id: app.id }), {
        body: {
          position: String(f.get("position")).trim(),
          department: String(f.get("department")),
          date_hired: String(f.get("date_hired")),
          employment_status: f.get("employment_status"),
          basic_salary: Number(f.get("basic_salary")),
          allowance: Number(f.get("allowance") || 0),
        },
      }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Hire ${app.full_name}`}
      onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="hire-form" className="btn btn-primary" disabled={busy}>{busy ? "Hiring…" : "Create employee"}</button></>}
    >
      <form id="hire-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <p className="muted small">Creates the employee record and salary, an onboarding checklist, and an HRMS login emailed to {app.email}.</p>
        <div className="form-row">
          <label className="field"><span>Position</span><input name="position" required defaultValue={app.job.title} /></label>
          <label className="field"><span>Department</span>
            <select name="department" defaultValue={app.job.department}>
              {[...new Set([app.job.department, ...departments])].map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
        </div>
        <div className="form-row">
          <label className="field"><span>Start date</span><input name="date_hired" type="date" required defaultValue={app.offer_start_date ?? todayISO()} /></label>
          <label className="field"><span>Employment status</span><select name="employment_status" defaultValue="Probationary">{EMPLOYMENT_STATUSES.filter((s) => s !== "Resigned" && s !== "Terminated").map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        <div className="form-row">
          <label className="field"><span>Basic salary (₱/mo)</span><input name="basic_salary" type="number" min={0} step="0.01" required defaultValue={app.offer_basic_salary ?? ""} /></label>
          <label className="field"><span>Allowance (₱/mo)</span><input name="allowance" type="number" min={0} step="0.01" defaultValue={app.offer_allowance ?? 0} /></label>
        </div>
      </form>
    </Modal>
  );
}

function HiredNotice({ result }: { result: HireResult }) {
  return (
    <div className="alert alert-success hired">
      <strong>{result.employee.full_name} is now employee {result.employee.employee_id}.</strong>
      <span>{result.onboarding.length} onboarding tasks created.</span>
      {result.account_created_for && result.invite_emailed && <span>Login details were emailed to {result.account_created_for}.</span>}
      {result.temporary_password && (
        <span>
          The invite email could not be sent. Give them this temporary password privately; they must change it at first sign-in:{" "}
          <code className="secret">{result.temporary_password}</code>
        </span>
      )}
      {!result.account_created_for && <span>They already had an HRMS login.</span>}
    </div>
  );
}

function Notes({ app, onAdded }: { app: ApplicationDetail; onAdded: (n: ApplicationNote) => void }) {
  const { request } = useAuth();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      onAdded(await request<ApplicationNote>(buildPath(HRMS_ROUTES.applicationNotes, { id: app.id }), { body: { body: body.trim() } }));
      setBody("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={`Team notes (${app.notes.length})`}>
      {app.notes.length > 0 && (
        <ul className="notes">
          {app.notes.map((n) => <li key={n.id}><p>{n.body}</p><span className="muted">{n.author_email ?? "HR"} · {formatDateTime(n.created_at)}</span></li>)}
        </ul>
      )}
      <form className="note-form" onSubmit={add}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <textarea className="input" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Private to the HR team" maxLength={4000} aria-label="Add a note" />
        <button className="btn btn-sm" disabled={busy || !body.trim()}>Add note</button>
      </form>
    </Section>
  );
}
