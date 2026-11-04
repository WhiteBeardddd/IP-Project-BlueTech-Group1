"use client";

import type { ApplicationStatus, HrmsSyncStatus, JobStatus, RecruiterAccountStatus } from "@bluetech/shared";
import { APPLICATION_STATUS_LABELS, isClosed } from "@bluetech/shared";
import type { ReactNode } from "react";

type Tone = "success" | "warning" | "info" | "danger" | "muted";

const JOB_STATUS: Record<JobStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "muted" },
  PENDING_APPROVAL: { label: "Awaiting approval", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  CLOSED: { label: "Closed", tone: "muted" },
  REJECTED: { label: "Changes requested", tone: "danger" },
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { label, tone } = JOB_STATUS[status];
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const tone: Tone = status === "RECOMMENDED_FOR_HIRE" ? "success" : status === "OFFER" ? "warning" : status === "REJECTED" ? "danger" : isClosed(status) ? "muted" : "info";
  return <span className={`badge badge-${tone}`}>{APPLICATION_STATUS_LABELS[status]}</span>;
}

export function AccountStatusBadge({ status }: { status: RecruiterAccountStatus }) {
  const tone: Tone = status === "ACTIVE" ? "success" : status === "PENDING" ? "warning" : "danger";
  return <span className={`badge badge-${tone}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export function HrmsSyncBadge({ status }: { status: HrmsSyncStatus }) {
  const map: Record<HrmsSyncStatus, [string, Tone]> = {
    NOT_SENT: ["Sending to HR…", "info"],
    SENT: ["Delivered to HR", "success"],
    FAILED: ["Delivery failed", "danger"],
  };
  const [label, tone] = map[status];
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export function PageHeader({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <div className="intro-kicker"><span /> {kicker}</div>
        <h1 className="page-title">{title}</h1>
      </div>
      {children && <div className="button-row">{children}</div>}
    </div>
  );
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry?: () => void }) {
  if (error) {
    return (
      <div className="notice error-notice" role="alert">
        {error} {onRetry && <button type="button" className="link-button" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  return loading ? <p className="muted-note">Loading…</p> : null;
}
