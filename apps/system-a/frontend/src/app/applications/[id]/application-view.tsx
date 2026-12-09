"use client";

import { ArrowLeft, CalendarBlank, Check, MapPin, X } from "@phosphor-icons/react";
import type { ApplicationStatus, MyApplicationDetail } from "@bluetech/shared";
import { APPLICANT_STATUS_COPY, buildPath, canWithdraw, isClosed, JOB_BOARD_ROUTES, stageIndex } from "@bluetech/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, money, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, EmptyState, LoadError, StaleNotice, StatusPill } from "../../components/ui";

/** Stages shown in the applicant tracker. */
const TRACK: { stage: ApplicationStatus; label: string }[] = [
  { stage: "APPLIED", label: "Applied" },
  { stage: "SCREENING", label: "Review" },
  { stage: "INITIAL_INTERVIEW", label: "Interview" },
  { stage: "TECHNICAL_EXAM", label: "Exam" },
  { stage: "FINAL_INTERVIEW", label: "Final interview" },
  { stage: "OFFER", label: "Offer" },
  { stage: "HIRED", label: "Hired" },
];

export default function ApplicationView({ id }: { id: string }) {
  const { request } = useAuth();
  const justApplied = useSearchParams().get("applied") === "1";
  const detail = useResource<MyApplicationDetail | null>(
    () => request<MyApplicationDetail>(buildPath(JOB_BOARD_ROUTES.me.application, { id })).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
    [id],
    5_000,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [decision, setDecision] = useState<"accept" | "decline" | null>(null);

  async function act(path: string, body: unknown) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      detail.setData(await request<MyApplicationDetail>(buildPath(path, { id }), { body }));
      detail.reload();
      setWithdrawing(false);
      setDecision(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (detail.error && !detail.data) return <main className="page container"><LoadError error={detail.error} onRetry={detail.reload} /></main>;
  if (detail.loading && !detail.data) return <main className="page container"><div className="skeleton-block tall" aria-label="Loading" /></main>;
  const d = detail.data;
  if (!d) {
    return (
      <main className="page container">
        <EmptyState title="Application not found" action={<Link className="btn" href="/applications">Back to my applications</Link>} />
      </main>
    );
  }

  const live = d.live;
  const status = live?.status ?? d.mirror.status;
  const copy = APPLICANT_STATUS_COPY[status];
  const offer = live?.offer;
  const closed = isClosed(status);
  // How far the applicant got, for the tracker (closed applications stop where they were).
  const reached = closed
    ? Math.max(0, ...(live?.timeline ?? []).map((t) => stageIndex(t.status)).filter((i) => i >= 0))
    : stageIndex(status);

  return (
    <main className="page container narrow-page">
      <Link className="back-link" href="/applications"><ArrowLeft size={16} aria-hidden="true" /> My applications</Link>
      {justApplied && <Alert tone="success">Application received. You can follow its progress and updates here.</Alert>}
      {d.stale && <StaleNotice what="This status" />}
      {detail.error && <Alert tone="warning">Could not refresh your application. Showing the last available status; updates will retry automatically.</Alert>}
      {error && !decision && <Alert>{error}</Alert>}

      <header className="app-head">
        <div>
          <h1>{live?.job.title ?? d.mirror.job_title}</h1>
          <p className="section-lede">{live?.job.department ?? d.mirror.department}{live?.job.location ? `, ${live.job.location}` : ""} <span className="mono">{d.mirror.reference_code}</span></p>
        </div>
        <StatusPill status={status} />
      </header>

      <ol className={`tracker${closed ? " is-closed" : ""}`} aria-label="Application progress">
        {TRACK.map((t, i) => {
          const current = i === reached && !closed;
          const done = i < reached || status === "HIRED" || t.stage === "APPLIED";
          const state = `${done ? "done" : "todo"}${current ? " current" : ""}`;
          return (
            <li key={t.stage} className={state} aria-current={current ? "step" : undefined}>
              <span className="tracker-dot">{done ? <Check size={12} weight="bold" aria-hidden="true" /> : null}</span>
              <span className="tracker-label">{t.label}</span>
            </li>
          );
        })}
      </ol>

      <section className={`status-card tone-${closed ? "closed" : status === "OFFER" ? "offer" : status === "HIRED" ? "good" : "progress"}`}>
        <h2>{copy.label}</h2>
        <p>{copy.detail}</p>
        {live?.next_step_at && !closed && (
          <div className="next-step">
            <span><CalendarBlank size={18} aria-hidden="true" />{formatDateTime(live.next_step_at)}</span>
            {live.next_step_location && <span><MapPin size={18} aria-hidden="true" />{live.next_step_location}</span>}
          </div>
        )}
      </section>

      {offer && status === "OFFER" && (
        <section className="offer-card">
          <h2>Your offer</h2>
          <dl className="offer-facts">
            <div><dt>Basic salary</dt><dd>{money(offer.basic_salary)}<small>/mo</small></dd></div>
            <div><dt>Allowance</dt><dd>{money(offer.allowance)}<small>/mo</small></dd></div>
            <div><dt>Start date</dt><dd>{offer.start_date ? formatDate(offer.start_date) : "To be agreed"}</dd></div>
          </dl>
          {offer.status === "PENDING" ? (
            <div className="form-actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => { setError(null); setDecision("accept"); }}>Accept offer</button>
              <button className="btn btn-ghost" disabled={busy} onClick={() => { setError(null); setDecision("decline"); }}>Decline offer</button>
            </div>
          ) : (
            <p className="offer-status">You {offer.status === "ACCEPTED" ? "accepted" : "declined"} this offer {timeAgo(offer.responded_at)}.</p>
          )}
        </section>
      )}

      {decision && offer?.status === "PENDING" && status === "OFFER" && (
        <OfferConfirmation
          choice={decision}
          jobTitle={live?.job.title ?? d.mirror.job_title}
          busy={busy}
          error={error}
          onCancel={() => { if (!busy) { setDecision(null); setError(null); } }}
          onConfirm={() => void act(JOB_BOARD_ROUTES.me.offerResponse, { accept: decision === "accept" })}
        />
      )}

      {live && live.timeline.length > 0 && (
        <section className="history">
          <h2 className="list-title">History</h2>
          <ol className="history-list">
            {[...live.timeline].reverse().map((t, i) => (
              <li key={`${t.at}-${i}`}>
                <time dateTime={t.at}>{formatDate(t.at)}</time>
                <div>
                  <strong>{t.label}</strong>
                  {t.note && <p>{t.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {canWithdraw(status) && status !== "OFFER" && (
        <section className="withdraw">
          {withdrawing ? (
            <form className="form" onSubmit={(e) => { e.preventDefault(); const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim(); void act(JOB_BOARD_ROUTES.me.withdraw, { reason: reason || null }); }}>
              <label className="field">
                <span className="label">Withdraw this application? <span className="optional">Telling us why is optional.</span></span>
                <textarea name="reason" rows={2} maxLength={1000} />
              </label>
              <div className="form-actions">
                <button className="btn btn-danger" disabled={busy}>Withdraw application</button>
                <button type="button" className="btn btn-ghost" onClick={() => setWithdrawing(false)}>Keep it</button>
              </div>
            </form>
          ) : (
            <button type="button" className="btn btn-danger-outline" onClick={() => setWithdrawing(true)}>Withdraw application</button>
          )}
        </section>
      )}

      <p className="fine-print">Submitted {formatDate(live?.submitted_at ?? d.mirror.created_at)}. Last synced with the HR system {timeAgo(d.mirror.last_synced_at)}.</p>
    </main>
  );
}

function OfferConfirmation({ choice, jobTitle, busy, error, onCancel, onConfirm }: {
  choice: "accept" | "decline";
  jobTitle: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const accepting = choice === "accept";

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    node.showModal();
    cancel.current?.focus();
    return () => {
      node.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  return (
    <dialog ref={dialog} className="offer-confirm" aria-labelledby="offer-confirm-title" aria-describedby="offer-confirm-description" aria-busy={busy} onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }} onClick={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <div className="offer-confirm-content">
        <button className="icon-btn offer-confirm-close" type="button" aria-label="Close confirmation" disabled={busy} onClick={onCancel}><X size={20} aria-hidden="true" /></button>
        <span className={`offer-confirm-icon${accepting ? "" : " is-decline"}`} aria-hidden="true">{accepting ? <Check size={26} weight="bold" /> : <X size={26} />}</span>
        <h2 id="offer-confirm-title">{accepting ? "Accept this offer?" : "Decline this offer?"}</h2>
        <p className="offer-confirm-role">{jobTitle}</p>
        <p id="offer-confirm-description">{accepting ? "You’re confirming that you’d like to accept this role. HR still needs to complete your hire; accepting the offer does not mark you as hired." : "Declining marks this application as withdrawn. You won’t be able to accept this offer afterward. If you’re unsure, keep reviewing it before deciding."}</p>
        {error && <Alert>{error}</Alert>}
        <div className="offer-confirm-actions">
          <button ref={cancel} className="btn" type="button" disabled={busy} onClick={onCancel}>Keep reviewing</button>
          <button className={`btn ${accepting ? "btn-primary" : "btn-danger"}`} type="button" disabled={busy} onClick={onConfirm}>{busy ? (accepting ? "Accepting…" : "Declining…") : accepting ? "Yes, accept offer" : "Yes, decline offer"}</button>
        </div>
      </div>
    </dialog>
  );
}
