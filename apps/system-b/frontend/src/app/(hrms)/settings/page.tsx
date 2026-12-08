"use client";

import type { CompanySettings, Department, IntegrationHealth } from "@bluetech/shared";
import { buildPath, HRMS_ROUTES } from "@bluetech/shared";
import { useState, type FormEvent } from "react";
import { Badge, LoadState, PageHeader } from "@/components/ui";
import { errorText } from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

type Tab = "company" | "departments" | "integration";

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("company");
  return (
    <RequireAuth permission="manageSettings">
      <PageHeader title="Settings" subtitle="Company details shown on the Job Board, the department list, and the health of the link between the two systems." />
      <div className="tabs" role="tablist">
        {(["company", "departments", "integration"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
            {t === "company" ? "Company" : t === "departments" ? "Departments" : "Integration"}
          </button>
        ))}
      </div>
      {tab === "company" && <CompanyForm />}
      {tab === "departments" && <Departments />}
      {tab === "integration" && <Integration />}
    </RequireAuth>
  );
}

function CompanyForm() {
  const { request } = useAuth();
  const settings = useResource(() => request<CompanySettings>(HRMS_ROUTES.settings), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const s = settings.data;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    try {
      settings.setData(await request<CompanySettings>(HRMS_ROUTES.settings, {
        method: "PATCH",
        body: {
          company_name: String(f.get("company_name")).trim(),
          tagline: String(f.get("tagline")).trim(),
          about: String(f.get("about")).trim() || null,
          hr_contact_email: String(f.get("hr_contact_email")).trim() || null,
          probation_months: Number(f.get("probation_months")),
        },
      }));
      setMsg({ ok: true, text: "Saved. The Job Board picks up the new details within a minute." });
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  if (!s) return <LoadState loading={settings.loading} error={settings.error} onRetry={settings.reload} />;
  return (
    <form className="card form narrow" onSubmit={save}>
      {msg && <div className={`alert ${msg.ok ? "alert-success" : "alert-error"}`} role="status">{msg.text}</div>}
      <label className="field"><span>Company name</span><input name="company_name" required maxLength={120} defaultValue={s.company_name} /></label>
      <label className="field"><span>Tagline</span><input name="tagline" maxLength={200} defaultValue={s.tagline} /></label>
      <label className="field"><span>About</span><textarea name="about" rows={5} maxLength={4000} defaultValue={s.about ?? ""} /><small className="muted">Shown on the Job Board’s About page.</small></label>
      <div className="form-row">
        <label className="field"><span>HR contact email</span><input name="hr_contact_email" type="email" defaultValue={s.hr_contact_email ?? ""} /></label>
        <label className="field"><span>Probation (months)</span><input name="probation_months" type="number" min={1} max={24} required defaultValue={s.probation_months} /></label>
      </div>
      <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button><span className="muted small">Last updated {formatDateTime(s.updated_at)}</span></div>
    </form>
  );
}

function Departments() {
  const { request } = useAuth();
  const list = useResource(() => request<Department[]>(HRMS_ROUTES.departments), []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      list.reload();
      setEditing(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run(async () => {
      await request(HRMS_ROUTES.departments, { body: { name: String(f.get("name")).trim(), description: String(f.get("description")).trim() || null } });
      form.reset();
    });
  }
  function rename(e: FormEvent<HTMLFormElement>, d: Department) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(() => request(buildPath(HRMS_ROUTES.department, { id: d.id }), { method: "PATCH", body: { name: String(f.get("name")).trim(), description: String(f.get("description")).trim() || null } }));
  }

  return (
    <>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Department</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.data.map((d) => editing === d.id ? (
                <tr key={d.id}>
                  <td colSpan={3}>
                    <form className="inline-form" onSubmit={(e) => rename(e, d)}>
                      <input className="input" name="name" required defaultValue={d.name} aria-label="Name" />
                      <input className="input" name="description" defaultValue={d.description ?? ""} placeholder="Description" aria-label="Description" />
                      <button className="btn btn-sm btn-primary" disabled={busy}>Save</button>
                      <button type="button" className="btn btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                    </form>
                    <small className="muted">Renaming updates every employee and job in this department.</small>
                  </td>
                </tr>
              ) : (
                <tr key={d.id}>
                  <td><strong>{d.name}</strong>{d.description && <span className="sub">{d.description}</span>}</td>
                  <td>{d.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="muted">Retired</Badge>}</td>
                  <td className="align-right">
                    <button className="link" onClick={() => setEditing(d.id)}>Edit</button>
                    <button className="link" disabled={busy} onClick={() => run(() => request(buildPath(HRMS_ROUTES.department, { id: d.id }), { method: "PATCH", body: { is_active: !d.is_active } }))}>{d.is_active ? "Retire" : "Restore"}</button>
                    <button className="link danger" disabled={busy} onClick={() => confirm(`Delete ${d.name}?`) && run(() => request(buildPath(HRMS_ROUTES.department, { id: d.id }), { method: "DELETE" }))}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <form className="inline-form table-add" onSubmit={add}>
            <input className="input" name="name" required maxLength={80} placeholder="New department" aria-label="New department name" />
            <input className="input" name="description" maxLength={300} placeholder="Description (optional)" aria-label="Description" />
            <button className="btn btn-primary btn-sm" disabled={busy}>Add</button>
          </form>
        </div>
      )}
    </>
  );
}

function Integration() {
  const { request } = useAuth();
  const health = useResource(() => request<IntegrationHealth>(HRMS_ROUTES.integrationHealth), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const h = health.data;

  async function retry(id: string) {
    setBusy(id);
    setError(null);
    try {
      await request(buildPath(HRMS_ROUTES.retryOutbox, { id }), { body: {} });
      health.reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  if (!h) return <LoadState loading={health.loading} error={health.error} onRetry={health.reload} />;
  return (
    <>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="stats">
        <div className="stat"><span>Job Board webhook</span><strong className="stat-text">{h.job_board_url ? "Configured" : "Not set"}</strong><small className="mono">{h.job_board_url ?? "Set JOB_BOARD_API_URL"}</small></div>
        <div className={`stat${h.outbox.failed ? " stat-attention" : ""}`}><span>Failed deliveries</span><strong>{h.outbox.failed}</strong><small>{h.outbox.pending} waiting to retry</small></div>
        <div className="stat"><span>Delivered, last 24h</span><strong>{h.outbox.sent_last_24h}</strong><small>Status updates sent to the Job Board</small></div>
        <div className="stat"><span>Brevo email</span><strong className="stat-text">{h.brevo_configured ? "Connected" : "Log only"}</strong><small>{h.brevo_configured ? "Invites are emailed" : "Set BREVO_API_KEY to send"}</small></div>
      </div>
      <section className="card">
        <div className="card-head"><div><h2>Recent webhook deliveries</h2><p className="muted card-sub">Every pipeline change is written to an outbox in the same transaction, then sent to the Job Board with an HMAC signature and retried with backoff.</p></div><button className="btn btn-sm" onClick={health.reload}>Refresh</button></div>
        {h.recent.length === 0 ? <p className="muted">No deliveries yet.</p> : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Event</th><th>Status</th><th className="num">Attempts</th><th>Created</th><th>Detail</th><th /></tr></thead>
              <tbody>
                {h.recent.map((o) => (
                  <tr key={o.id}>
                    <td><span className="mono">{o.event_type}</span><span className="sub mono">{o.id.slice(0, 8)}</span></td>
                    <td>{o.status === "SENT" ? <Badge tone="success">Sent</Badge> : o.status === "FAILED" ? <Badge tone="danger">Failed</Badge> : <Badge tone="warning">Pending</Badge>}</td>
                    <td className="num">{o.attempts}</td>
                    <td className="muted">{timeAgo(o.created_at)}</td>
                    <td className="muted small">{o.status === "SENT" ? `Delivered ${formatDateTime(o.sent_at)}` : o.last_error ?? (o.next_attempt_at ? `Next try ${formatDateTime(o.next_attempt_at)}` : "")}</td>
                    <td className="align-right">{o.status !== "SENT" && <button className="link" disabled={busy === o.id} onClick={() => retry(o.id)}>{busy === o.id ? "Retrying…" : "Retry now"}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
