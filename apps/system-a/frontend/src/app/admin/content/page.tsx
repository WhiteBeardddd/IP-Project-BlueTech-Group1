"use client";

import type { JobsPage, PortalSettings } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useState, type FormEvent } from "react";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, LoadError } from "../../components/ui";

const MAX_FEATURED = 6;

export default function ContentPage() {
  const { request } = useAuth();
  const settings = useResource(() => request<PortalSettings>(JOB_BOARD_ROUTES.admin.settings), []);
  const jobs = useResource(() => api<JobsPage>(JOB_BOARD_ROUTES.jobs, { query: { pageSize: 50 } }), []);
  const [featured, setFeatured] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const s = settings.data;
  const picked = featured ?? s?.featured_job_ids ?? [];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    try {
      settings.setData(await request<PortalSettings>(JOB_BOARD_ROUTES.admin.settings, {
        method: "PATCH",
        body: {
          hero_title: String(f.get("hero_title")).trim(),
          hero_subtitle: String(f.get("hero_subtitle")).trim(),
          announcement: String(f.get("announcement")).trim() || null,
          featured_job_ids: picked,
        },
      }));
      setFeatured(null);
      setMsg({ ok: true, text: "Saved. The homepage shows the new content now." });
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string) => setFeatured(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(0, MAX_FEATURED));

  if (settings.error) return <LoadError error={settings.error} onRetry={settings.reload} />;
  if (!s) return <div className="skeleton-block" aria-label="Loading" />;
  return (
    <>
      <header className="page-head">
        <h1>Homepage</h1>
        <p className="section-lede">The headline, announcement and featured roles on the Job Board homepage. Last changed {formatDateTime(s.updated_at)}.</p>
      </header>
      <form className="form panel" onSubmit={save}>
        {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        <label className="field"><span className="label">Headline</span><input name="hero_title" required maxLength={120} defaultValue={s.hero_title} /></label>
        <label className="field"><span className="label">Subheading</span><textarea name="hero_subtitle" rows={2} maxLength={240} defaultValue={s.hero_subtitle} /><small className="hint">Keep it under 20 words.</small></label>
        <label className="field"><span className="label">Announcement <span className="optional">(optional)</span></span><input name="announcement" maxLength={200} defaultValue={s.announcement ?? ""} placeholder="e.g. Walk-in interviews this Saturday at our Makati office" /><small className="hint">Shown in a strip above the homepage hero. Leave empty to hide it.</small></label>

        <fieldset className="fieldset">
          <legend>Featured roles <span className="optional">{picked.length}/{MAX_FEATURED}. With none picked, the newest roles show.</span></legend>
          {jobs.error && <LoadError error={jobs.error} onRetry={jobs.reload} />}
          {jobs.data?.stale && <Alert tone="warning">The HRMS is unreachable, so this list may be out of date.</Alert>}
          <ul className="pick-list">
            {jobs.data?.data.map((j) => (
              <li key={j.id}>
                <label className="check">
                  <input type="checkbox" checked={picked.includes(j.id)} disabled={!picked.includes(j.id) && picked.length >= MAX_FEATURED} onChange={() => toggle(j.id)} />
                  <span><strong>{j.title}</strong> <span className="muted-text">{j.department}</span></span>
                </label>
              </li>
            ))}
            {jobs.data && jobs.data.data.length === 0 && <li className="muted-text">No open roles in the HRMS.</li>}
          </ul>
        </fieldset>
        <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save homepage"}</button></div>
      </form>
    </>
  );
}
