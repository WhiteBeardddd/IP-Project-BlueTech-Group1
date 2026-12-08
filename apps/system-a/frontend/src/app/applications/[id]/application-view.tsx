"use client";

import { ArrowLeft, CalendarBlank, Check, MapPin } from "@phosphor-icons/react";
import type { ApplicationStatus, MyApplicationDetail } from "@bluetech/shared";
import { APPLICANT_STATUS_COPY, buildPath, canWithdraw, isClosed, JOB_BOARD_ROUTES, stageIndex } from "@bluetech/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, money, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, EmptyState, LoadError, StaleNotice, StatusPill } from "../../components/ui";

/** Stages shown in the tracker. OFFER and HIRED are merged into the last two steps. */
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
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  async function act(path: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      detail.setData(await request<MyApplicationDetail>(buildPath(path, { id }), { body }));
      setWithdrawing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (detail.error) return <main className="page container"><LoadError error={detail.error} onRetry={detail.reload} /></main>;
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
      {justApplied && <Alert tone="success">Application sent. The hiring team has it now, and we’ll email you when it moves.</Alert>}
      {d.stale && <StaleNotice what="This status" />}
      {error && <Alert>{error}</Alert>}

      <header className="app-head">
        <div>
          <h1>{live?.job.title ?? d.mirror.job_title}</h1>
          <p className="section-lede">{live?.job.department ?? d.mirror.department}{live?.job.location ? `, ${live.job.location}` : ""} <span className="mono">{d.mirror.reference_code}</span></p>
        </div>
        <StatusPill status={status} />
      </header>

      <ol className={`tracker${closed ? " is-closed" : ""}`} aria-label="Application progress">
        {TRACK.map((t, i) => {
          const state = i < reached || status === "HIRED" ? "done" : i === reached && !closed ? "current" : "todo";
          return (
            <li key={t.stage} className={state} aria-current={state === "current" ? "step" : undefined}>
              <span className="tracker-dot">{state === "done" ? <Check size={12} weight="bold" aria-hidden="true" /> : null}</span>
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
              <button className="btn btn-primary" disabled={busy} onClick={() => confirm("Accept this offer? The HR team will contact you about your first day.") && act(JOB_BOARD_ROUTES.me.offerResponse, { accept: true })}>Accept offer</button>
              <button className="btn btn-ghost" disabled={busy} onClick={() => confirm("Decline this offer? This closes your application and can’t be undone.") && act(JOB_BOARD_ROUTES.me.offerResponse, { accept: false })}>Decline</button>
            </div>
          ) : (
            <p className="offer-status">You {offer.status === "ACCEPTED" ? "accepted" : "declined"} this offer {timeAgo(offer.responded_at)}.</p>
          )}
        </section>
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
            <button type="button" className="text-link danger" onClick={() => setWithdrawing(true)}>Withdraw application</button>
          )}
        </section>
      )}

      <p className="fine-print">Submitted {formatDate(live?.submitted_at ?? d.mirror.created_at)}. Last synced with the HR system {timeAgo(d.mirror.last_synced_at)}.</p>
    </main>
  );
}
