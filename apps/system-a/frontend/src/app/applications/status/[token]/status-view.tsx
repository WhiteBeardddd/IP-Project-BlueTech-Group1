"use client";

import type { ApplicationStatusView } from "@bluetech/shared";
import {
  APPLICATION_STATUS_LABELS,
  buildPath,
  isClosed,
  JOB_BOARD_ROUTES,
  PIPELINE_STAGES,
} from "@bluetech/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, errorText } from "@/lib/api";
import { formatDate, formatDateTime, money } from "@/lib/format";
import { CheckIcon } from "../../../components/icons";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; view: ApplicationStatusView };

export default function StatusView({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    api<ApplicationStatusView>(buildPath(JOB_BOARD_ROUTES.applicationStatus, { token }), { signal: controller.signal })
      .then((view) => setState({ kind: "ready", view }))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setState(err instanceof ApiError && err.status === 404 ? { kind: "missing" } : { kind: "error", message: errorText(err) });
      });
    return () => controller.abort();
  }, [token]);

  if (state.kind === "loading") return <main className="main-content"><p className="muted-note">Loading your application…</p></main>;
  if (state.kind !== "ready") {
    return (
      <main className="main-content">
        <div className="empty-state">
          <h2>{state.kind === "missing" ? "We couldn’t find that application" : "We couldn’t load your application"}</h2>
          <p>{state.kind === "missing" ? "Check that you copied the whole link from your confirmation." : state.message}</p>
          <Link className="search-button" href="/jobs">Browse open positions</Link>
        </div>
      </main>
    );
  }

  const { view } = state;
  return (
    <main className="main-content status-page">
      <div className="intro-kicker"><span /> YOUR APPLICATION · {view.reference_code}</div>
      <h1 className="page-title">{view.job_title}</h1>
      <p className="intro-copy">{view.company_name ? `${view.company_name} · ` : ""}Submitted {formatDate(view.submitted_at)} · Last updated {formatDateTime(view.updated_at)}</p>

      <section className="panel">
        <div className="status-headline">
          <span className={`badge badge-${badgeTone(view.status)}`}>{view.status_label}</span>
          <p>{statusMessage(view)}</p>
        </div>
        <Progress status={view.status} />
      </section>

      {view.offer && <OfferCard token={token} view={view} onChange={(next) => setState({ kind: "ready", view: next })} />}
    </main>
  );
}

function Progress({ status }: { status: ApplicationStatusView["status"] }) {
  const closed = isClosed(status);
  const current = closed ? -1 : PIPELINE_STAGES.indexOf(status);
  return (
    <ol className="progress" aria-label="Application progress">
      {PIPELINE_STAGES.map((stage, i) => {
        const state = closed ? "inactive" : i < current ? "done" : i === current ? "current" : "upcoming";
        return (
          <li key={stage} className={`progress-step ${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="progress-dot">{state === "done" ? <CheckIcon /> : i + 1}</span>
            <span className="progress-label">{APPLICATION_STATUS_LABELS[stage]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function OfferCard({ token, view, onChange }: { token: string; view: ApplicationStatusView; onChange: (v: ApplicationStatusView) => void }) {
  const offer = view.offer!;
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(accept: boolean) {
    const question = accept
      ? "Accept this offer? Your details will be passed to our HR team to begin onboarding."
      : "Decline this offer? This closes your application and can’t be undone.";
    if (!window.confirm(question)) return;
    setBusy(accept ? "accept" : "decline");
    setError(null);
    try {
      onChange(await api<ApplicationStatusView>(buildPath(JOB_BOARD_ROUTES.respondToOffer, { token }), { body: { accept } }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel offer-card" aria-labelledby="offer-title">
      <div className="panel-heading">
        <h2 id="offer-title">Your job offer</h2>
        <span className={`badge badge-${offer.status === "ACCEPTED" ? "success" : offer.status === "DECLINED" ? "muted" : "warning"}`}>{offer.status === "PENDING" ? "Awaiting your answer" : offer.status === "ACCEPTED" ? "Accepted" : "Declined"}</span>
      </div>
      <dl className="fact-grid">
        <div><dt>Basic salary</dt><dd>{money(offer.basic_salary)} / month</dd></div>
        <div><dt>Allowance</dt><dd>{money(offer.allowance)} / month</dd></div>
        <div><dt>Start date</dt><dd>{offer.start_date ? formatDate(offer.start_date) : "To be confirmed"}</dd></div>
      </dl>
      {offer.status === "PENDING" && (
        <>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="button-row">
            <button className="search-button" type="button" disabled={!!busy} onClick={() => respond(true)}>{busy === "accept" ? "Accepting…" : "Accept offer"}</button>
            <button className="secondary-button" type="button" disabled={!!busy} onClick={() => respond(false)}>{busy === "decline" ? "Declining…" : "Decline"}</button>
          </div>
        </>
      )}
    </section>
  );
}

function badgeTone(status: ApplicationStatusView["status"]) {
  if (status === "RECOMMENDED_FOR_HIRE") return "success";
  if (status === "OFFER") return "warning";
  if (isClosed(status)) return "muted";
  return "info";
}

function statusMessage(view: ApplicationStatusView): string {
  switch (view.status) {
    case "APPLIED":
      return "We’ve received your application and will review it soon.";
    case "OFFER":
      return view.offer?.status === "PENDING" ? "Good news! We’ve made you an offer — see the details below." : "We’re preparing an offer for you.";
    case "RECOMMENDED_FOR_HIRE":
      return "Welcome aboard! Your details have been passed to our HR team, who will contact you about onboarding.";
    case "REJECTED":
      return "Thank you for your interest. We’ve decided to move forward with other candidates for this role.";
    case "WITHDRAWN":
      return view.offer?.status === "DECLINED" ? "You declined the offer, and this application is now closed." : "This application has been withdrawn.";
    default:
      return `You’re in the ${APPLICATION_STATUS_LABELS[view.status]} stage. We’ll update this page as things progress.`;
  }
}
