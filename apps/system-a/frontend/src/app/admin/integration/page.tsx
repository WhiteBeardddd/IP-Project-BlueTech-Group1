"use client";

import { ArrowDownLeft, ArrowUpRight } from "@phosphor-icons/react";
import type { IntegrationLogEntry, Paginated, WebhookInboxEntry } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, EmptyState, LoadError } from "../../components/ui";

type Ping = { hrms_online: boolean; latency_ms: number | null; brevo_configured: boolean };
type Tab = "log" | "webhooks";

export default function IntegrationPage() {
  const { request } = useAuth();
  const [tab, setTab] = useState<Tab>("log");
  const [ping, setPing] = useState<Ping | null>(null);
  const [pinging, setPinging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runPing() {
    setPinging(true);
    setError(null);
    try {
      setPing(await request<Ping>(JOB_BOARD_ROUTES.admin.pingHrms, { body: {} }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPinging(false);
    }
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1>Integration</h1>
          <p className="section-lede">Calls to the HRMS, Brevo and Gemini, and signed webhooks from the HRMS. Chat messages and API keys are never included in these logs.</p>
        </div>
        <button className="btn btn-primary" onClick={runPing} disabled={pinging}>{pinging ? "Checking…" : "Check HRMS now"}</button>
      </header>
      {error && <Alert>{error}</Alert>}
      {ping && (
        <Alert tone={ping.hrms_online ? "success" : "error"}>
          {ping.hrms_online ? `HRMS answered in ${ping.latency_ms} ms. Cached jobs were cleared.` : "The HRMS did not answer. Check that it is running and that HRMS_API_URL is right."}{" "}
          Brevo email is {ping.brevo_configured ? "configured" : "not configured, so emails are only logged"}.
        </Alert>
      )}

      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === "log"} className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>Outbound calls</button>
        <button role="tab" aria-selected={tab === "webhooks"} className={tab === "webhooks" ? "on" : ""} onClick={() => setTab("webhooks")}>Webhook inbox</button>
      </div>
      {tab === "log" ? <CallLog /> : <Inbox />}
    </>
  );
}

function CallLog() {
  const { request } = useAuth();
  const [target, setTarget] = useState<"" | "HRMS" | "BREVO" | "GEMINI">("");
  const [failedOnly, setFailedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const log = useResource(
    () => request<Paginated<IntegrationLogEntry>>(JOB_BOARD_ROUTES.admin.integrationLog, { query: { target, failed_only: failedOnly || undefined, page, pageSize: 25 } }),
    [target, failedOnly, page],
  );
  const data = log.data;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <>
      <div className="filters">
        <label className="filter-select"><span className="sr-only">Target</span>
          <select value={target} onChange={(e) => { setTarget(e.target.value as typeof target); setPage(1); }} aria-label="Target">
            <option value="">All integrations</option><option value="HRMS">HRMS only</option><option value="BREVO">Brevo only</option><option value="GEMINI">Gemini only</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={failedOnly} onChange={(e) => { setFailedOnly(e.target.checked); setPage(1); }} /> Failures only</label>
        <button className="btn btn-ghost" onClick={log.reload}>Refresh</button>
      </div>
      {log.error && <LoadError error={log.error} onRetry={log.reload} />}
      {data && (data.data.length === 0 ? <EmptyState title="Nothing logged yet" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Call</th><th>Result</th><th className="num">Time</th></tr></thead>
            <tbody>
              {data.data.map((e) => (
                <tr key={e.id}>
                  <td title={formatDateTime(e.created_at)}>{timeAgo(e.created_at)}</td>
                  <td>
                    <span className="call">
                      {e.direction === "INBOUND" ? <ArrowDownLeft size={14} aria-label="Inbound" /> : <ArrowUpRight size={14} aria-label="Outbound" />}
                      <span className="mono">{e.target} {e.method} {e.path}</span>
                    </span>
                    {e.error && <span className="sub error-text">{e.error}</span>}
                  </td>
                  <td><span className={`pill ${e.ok ? "pill-good" : "pill-closed"}`}>{e.status_code ?? "No response"}</span></td>
                  <td className="num">{e.duration_ms !== null ? `${e.duration_ms} ms` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
              <span>Page {page} of {pages}</span>
              <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</button>
            </nav>
          )}
        </div>
      ))}
    </>
  );
}

function Inbox() {
  const { request } = useAuth();
  const inbox = useResource(() => request<WebhookInboxEntry[]>(JOB_BOARD_ROUTES.admin.webhooks), []);
  return (
    <>
      <p className="section-lede">Each event is applied once, keyed by its event id, so HRMS retries never double-notify an applicant.</p>
      {inbox.error && <LoadError error={inbox.error} onRetry={inbox.reload} />}
      {inbox.data && (inbox.data.length === 0 ? <EmptyState title="No webhooks received yet">They arrive when HR moves an application in the HRMS.</EmptyState> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Received</th><th>Event</th><th>Change</th><th>Result</th></tr></thead>
            <tbody>
              {inbox.data.map((w) => {
                const change = (w.payload as { data?: { change?: { from?: string | null; to?: string }; application?: { reference_code?: string } } } | null)?.data;
                return (
                  <tr key={w.event_id}>
                    <td title={formatDateTime(w.received_at)}>{timeAgo(w.received_at)}</td>
                    <td><span className="mono">{w.event_type}</span><span className="sub mono">{w.event_id.slice(0, 8)}</span></td>
                    <td>{change?.change ? `${change.application?.reference_code ?? ""} ${change.change.from ?? "new"} to ${change.change.to}` : "-"}</td>
                    <td>{w.error ? <span className="pill pill-closed" title={w.error}>Failed</span> : w.processed_at ? <span className="pill pill-good">Applied</span> : <span className="pill pill-neutral">Pending</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
