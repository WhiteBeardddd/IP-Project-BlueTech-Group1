"use client";

import { Clock, MapPin, WarningCircle } from "@phosphor-icons/react";
import type { ApplicationStatus, PublicJob } from "@bluetech/shared";
import { APPLICANT_STATUS_COPY } from "@bluetech/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { salaryRange, timeAgo } from "@/lib/format";

type Tone = "neutral" | "progress" | "offer" | "good" | "closed";

const STATUS_TONE: Record<ApplicationStatus, Tone> = {
  APPLIED: "neutral",
  SCREENING: "progress",
  INITIAL_INTERVIEW: "progress",
  TECHNICAL_EXAM: "progress",
  FINAL_INTERVIEW: "progress",
  OFFER: "offer",
  HIRED: "good",
  REJECTED: "closed",
  WITHDRAWN: "closed",
};

/** Applicant-facing status wording (never the internal HR label). */
export function StatusPill({ status }: { status: ApplicationStatus }) {
  return <span className={`pill pill-${STATUS_TONE[status]}`}>{APPLICANT_STATUS_COPY[status].label}</span>;
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="pill pill-neutral">{children}</span>;
}

/** One job in a list: the whole row is the link. */
export function JobRow({ job }: { job: PublicJob }) {
  const pay = salaryRange(job.salary_min, job.salary_max);
  return (
    <li>
      <Link className="job-row job-card" href={`/jobs/${job.id}`}>
        <div className="job-row-main">
          <div className="job-company"><span className="job-company-mark" aria-hidden="true">B</span><span>BlueTech<span className="job-company-team">{job.department}</span></span></div>
          <strong className="job-title">{job.title}</strong>
          {job.summary && <p className="job-summary">{job.summary}</p>}
          <div className="job-meta">
            <span><MapPin size={15} aria-hidden="true" />{job.location}</span>
            <span><Clock size={15} aria-hidden="true" />{job.employment_type}</span>
          </div>
          <div className="job-card-tags"><span>{job.work_setup}</span><span>{job.openings} {job.openings === 1 ? "opening" : "openings"}</span></div>
        </div>
        <div className="job-row-side">
          {pay ? <span className="job-pay">{pay}<small> / month</small></span> : <span className="job-salary-unlisted">Salary not listed</span>}
          <span className="job-posted">{job.published_at ? `Posted ${timeAgo(job.published_at)}` : ""}</span>
          <span className="job-view-label">View role</span>
        </div>
      </Link>
    </li>
  );
}

export function JobListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="job-list" aria-label="Loading jobs">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="job-row skeleton-row"><span className="sk sk-title" /><span className="sk sk-line" /><span className="sk sk-meta" /></li>
      ))}
    </ul>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "info" | "success" | "warning"; children: ReactNode }) {
  return <div className={`alert alert-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

/** Shown when the Job Board is serving cached data because the HRMS is unreachable. */
export function StaleNotice({ what = "Job listings" }: { what?: string }) {
  return (
    <div className="alert alert-warning stale">
      <WarningCircle size={18} aria-hidden="true" />
      <span>{what} may be a few minutes out of date. We can’t reach the HR system right now.</span>
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Alert>
      {error} {onRetry && <button type="button" className="text-link" onClick={onRetry}>Try again</button>}
    </Alert>
  );
}
