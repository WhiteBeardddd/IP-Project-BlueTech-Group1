"use client";

import type { PortalOverview } from "@bluetech/shared";
import { APPLICANT_STATUS_COPY, JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { LoadError } from "../components/ui";

export default function AdminOverviewPage() {
  const { request } = useAuth();
  const overview = useResource(() => request<PortalOverview>(JOB_BOARD_ROUTES.admin.overview), []);
  const o = overview.data;

  return (
    <>
      <header className="page-head row">
        <div>
          <h1>Portal overview</h1>
          <p className="section-lede">Applicant accounts on the Job Board and the health of its link to the HRMS. Recruiting decisions happen in the HRMS.</p>
        </div>
        <button className="btn btn-ghost" onClick={overview.reload} disabled={overview.loading}>Refresh</button>
      </header>
      {overview.error && <LoadError error={overview.error} onRetry={overview.reload} />}
      {!o && !overview.error && <div className="skeleton-block" aria-label="Loading" />}
      {o && (
        <>
          <section className={`health ${o.integration.hrms_online ? "ok" : "down"}`}>
            <span className="health-dot" aria-hidden="true" />
            <div>
              <strong>{o.integration.hrms_online ? "HRMS connected" : "HRMS unreachable"}</strong>
              <span>
                {o.integration.hrms_online ? `Responded in ${o.integration.hrms_latency_ms} ms. ` : "Jobs are served from cache and new applications will fail until it’s back. "}
                Last webhook {o.integration.last_webhook_at ? timeAgo(o.integration.last_webhook_at) : "never"}.
              </span>
            </div>
            <Link className="text-link" href="/admin/integration">Details</Link>
          </section>

          <div className="metric-grid">
            <Metric label="Applicants" value={o.applicants.total} note={`${o.applicants.new_7d} joined this week`} href="/admin/applicants" />
            <Metric label="Suspended" value={o.applicants.suspended} note="Can’t sign in or apply" href="/admin/applicants?status=SUSPENDED" />
            <Metric label="Applications" value={o.applications.total} note="Submitted through the portal" />
            <Metric label="HRMS calls, 24h" value={o.integration.calls_24h} note={`${o.integration.failures_24h} failed${o.integration.avg_duration_ms !== null ? `, avg ${o.integration.avg_duration_ms} ms` : ""}`} href="/admin/integration" />
            <Metric label="Webhooks in, 24h" value={o.integration.webhooks_24h} note="Status updates from the HRMS" href="/admin/integration" />
            <Metric label="Emails sent, 24h" value={o.integration.emails_24h} note="Through Brevo" />
          </div>

          <section className="panel">
            <h2 className="list-title">Applications by status</h2>
            <ul className="status-bars">
              {o.applications.by_status.filter((s) => s.count > 0).map((s) => {
                const max = Math.max(...o.applications.by_status.map((x) => x.count), 1);
                return (
                  <li key={s.status}>
                    <span>{APPLICANT_STATUS_COPY[s.status].label}</span>
                    <span className="bar" style={{ width: `${(s.count / max) * 100}%` }} />
                    <strong>{s.count}</strong>
                  </li>
                );
              })}
              {o.applications.total === 0 && <li className="muted-text">No applications yet.</li>}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function Metric({ label, value, note, href }: { label: string; value: number; note: string; href?: string }) {
  const body = <><span>{label}</span><strong>{value.toLocaleString("en-PH")}</strong><small>{note}</small></>;
  return href ? <Link className="metric" href={href}>{body}</Link> : <div className="metric">{body}</div>;
}
