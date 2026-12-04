"use client";

import type {
  ApplicationStatus,
  AttendanceStatus,
  EmploymentStatus,
  JobStatus,
  OfferStatus,
  Paginated,
  Payslip,
} from "@bluetech/shared";
import { APPLICATION_STATUS_LABELS } from "@bluetech/shared";
import { useEffect, useRef, type ReactNode } from "react";
import { formatDate, money } from "@/lib/format";

type Tone = "success" | "warning" | "info" | "danger" | "muted";

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

const EMPLOYMENT_TONE: Record<EmploymentStatus, Tone> = {
  Regular: "success",
  Probationary: "info",
  Contractual: "warning",
  Active: "success",
  "On Leave": "warning",
  Resigned: "muted",
  Terminated: "danger",
};
export const EmploymentBadge = ({ status }: { status: EmploymentStatus }) => <Badge tone={EMPLOYMENT_TONE[status]}>{status}</Badge>;

const ATTENDANCE_TONE: Record<AttendanceStatus, Tone> = { Present: "success", Late: "warning", Absent: "danger", "On Leave": "info" };
export const AttendanceBadge = ({ status }: { status: AttendanceStatus }) => <Badge tone={ATTENDANCE_TONE[status]}>{status}</Badge>;

const STAGE_TONE: Record<ApplicationStatus, Tone> = {
  APPLIED: "muted",
  SCREENING: "info",
  INITIAL_INTERVIEW: "info",
  TECHNICAL_EXAM: "info",
  FINAL_INTERVIEW: "info",
  OFFER: "warning",
  HIRED: "success",
  REJECTED: "danger",
  WITHDRAWN: "muted",
};
export const StageBadge = ({ status }: { status: ApplicationStatus }) => <Badge tone={STAGE_TONE[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>;

const JOB_TONE: Record<JobStatus, Tone> = { DRAFT: "muted", OPEN: "success", CLOSED: "danger" };
const JOB_LABEL: Record<JobStatus, string> = { DRAFT: "Draft", OPEN: "Open", CLOSED: "Closed" };
export const JobStatusBadge = ({ status }: { status: JobStatus }) => <Badge tone={JOB_TONE[status]}>{JOB_LABEL[status]}</Badge>;

const OFFER_TONE: Record<OfferStatus, Tone> = { PENDING: "warning", ACCEPTED: "success", DECLINED: "danger" };
const OFFER_LABEL: Record<OfferStatus, string> = { PENDING: "Offer pending", ACCEPTED: "Offer accepted", DECLINED: "Offer declined" };
export const OfferBadge = ({ status }: { status: OfferStatus }) => <Badge tone={OFFER_TONE[status]}>{OFFER_LABEL[status]}</Badge>;

/** 1–5 stars; click the current value again to clear. */
export function Stars({ value, onChange, disabled }: { value: number | null; onChange?: (v: number | null) => void; disabled?: boolean }) {
  return (
    <span className="stars" role={onChange ? "radiogroup" : undefined} aria-label={`Rating: ${value ?? "none"} of 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" className={`star${value !== null && n <= value ? " on" : ""}`} disabled={disabled} aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={value === n} onClick={() => onChange(value === n ? null : n)}>★</button>
        ) : (
          <span key={n} className={`star${value !== null && n <= value ? " on" : ""}`} aria-hidden="true">★</span>
        ),
      )}
    </span>
  );
}

/** Centered dialog for short forms and confirmations. */
export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-head"><h2 id="modal-title">{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button></header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <span className="progress" title={`${done} of ${total} done`}>
      <span className="progress-track"><span className="progress-fill" style={{ width: `${pct}%` }} /></span>
      <span className="progress-label">{done}/{total}</span>
    </span>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry?: () => void }) {
  if (error) {
    return (
      <div className="alert alert-error" role="alert">
        {error} {onRetry && <button type="button" className="link" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  return loading ? <p className="muted">Loading…</p> : null;
}

export function Pager<T>({ page, onPage }: { page: Paginated<T>; onPage: (n: number) => void }) {
  const pages = Math.ceil(page.total / page.pageSize);
  if (pages <= 1) return <p className="table-foot muted">{page.total} {page.total === 1 ? "record" : "records"}</p>;
  return (
    <div className="table-foot">
      <span className="muted">{page.total} records</span>
      <div className="pager">
        <button className="btn btn-sm" disabled={page.page <= 1} onClick={() => onPage(page.page - 1)}>Previous</button>
        <span>Page {page.page} of {pages}</span>
        <button className="btn btn-sm" disabled={page.page >= pages} onClick={() => onPage(page.page + 1)}>Next</button>
      </div>
    </div>
  );
}

/** Slide-in panel from the right. Closes on Escape or backdrop click, and traps focus while open. */
export function Drawer({ title, subtitle, onClose, children, footer }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  // Callers pass inline functions; keep the latest without re-running the mount effect
  // (which would steal focus from inputs on every render).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // A dialog opened from inside the drawer handles its own keys.
      if (document.querySelector(".modal")) return;
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !panel.current) return;
      const focusable = panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])");
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, []);

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" ref={panel} tabIndex={-1}>
        <header className="drawer-header">
          <div>
            <h2 id="drawer-title">{title}</h2>
            {subtitle && <div className="muted">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-footer">{footer}</footer>}
      </aside>
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="drawer-section">
      <div className="section-head"><h3>{title}</h3>{action}</div>
      {children}
    </section>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>)}
    </dl>
  );
}

/** Printable payslip body. */
export function PayslipView({ payslip }: { payslip: Payslip }) {
  return (
    <div className="payslip">
      <div className="payslip-head">
        <div><strong>BlueTech</strong><span className="muted">Payslip</span></div>
        <div className="align-right"><strong>{formatDate(payslip.payroll_date)}</strong><span className="muted">Pay date</span></div>
      </div>
      <Facts items={[
        ["Employee", `${payslip.employee.full_name} (${payslip.employee.employee_id})`],
        ["Position", `${payslip.employee.position} · ${payslip.employee.department}`],
      ]} />
      <table className="payslip-lines">
        <tbody>
          <tr><td>Basic salary</td><td className="num">{money(payslip.basic_salary)}</td></tr>
          <tr><td>Allowance</td><td className="num">{money(payslip.allowance)}</td></tr>
          <tr><td>Deductions</td><td className="num">− {money(payslip.deductions)}</td></tr>
          <tr className="total"><td>Net pay</td><td className="num">{money(payslip.net_salary)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
