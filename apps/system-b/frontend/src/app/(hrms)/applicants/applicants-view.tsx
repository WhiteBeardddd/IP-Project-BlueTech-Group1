"use client";

import type { ApplicationCard, ApplicationStatus, Job, Paginated } from "@bluetech/shared";
import { APPLICATION_STATUS_LABELS, HRMS_ROUTES, PIPELINE_STAGES } from "@bluetech/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState, LoadState, OfferBadge, PageHeader, StageBadge, Stars } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import ApplicationDrawer from "./application-drawer";

const BOARD_LIMIT = 100;

export default function ApplicantsView() {
  const { request } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openId = params.get("open");
  const jobId = params.get("job") ?? "";
  const [view, setView] = useState<"board" | "closed">("board");
  const [search, setSearch] = useState("");

  const jobs = useResource(() => request<Paginated<Job>>(HRMS_ROUTES.jobs, { query: { pageSize: 100 } }), []);
  const apps = useResource(
    () =>
      request<Paginated<ApplicationCard>>(HRMS_ROUTES.applications, {
        query: { job_id: jobId, search, pageSize: BOARD_LIMIT },
      }),
    [jobId, search],
  );

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const byStage = useMemo(() => {
    const groups = new Map<ApplicationStatus, ApplicationCard[]>();
    for (const a of apps.data?.data ?? []) groups.set(a.status, [...(groups.get(a.status) ?? []), a]);
    return groups;
  }, [apps.data]);
  const closed = [...(byStage.get("REJECTED") ?? []), ...(byStage.get("WITHDRAWN") ?? [])];
  const selectedJob = jobs.data?.data.find((j) => j.id === jobId);

  return (
    <>
      <PageHeader
        title="Applicants"
        subtitle={selectedJob ? `${selectedJob.title} · ${selectedJob.department}` : "Everyone who applied through the Job Board. Open a card to review, schedule, advance, offer or hire."}
      />

      <div className="toolbar">
        <label className="inline-field">Job
          <select className="input" value={jobId} onChange={(e) => setParam("job", e.target.value || null)}>
            <option value="">All jobs</option>
            {jobs.data?.data.map((j) => <option key={j.id} value={j.id}>{j.title}{j.status !== "OPEN" ? ` (${j.status.toLowerCase()})` : ""}</option>)}
          </select>
        </label>
        <label className="inline-field search">Search
          <input className="input" type="search" placeholder="Name, email or reference code" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="segmented" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === "board"} className={view === "board" ? "on" : ""} onClick={() => setView("board")}>Pipeline</button>
          <button role="tab" aria-selected={view === "closed"} className={view === "closed" ? "on" : ""} onClick={() => setView("closed")}>Rejected & withdrawn{closed.length ? ` (${closed.length})` : ""}</button>
        </div>
      </div>

      <LoadState loading={apps.loading && !apps.data} error={apps.error} onRetry={apps.reload} />
      {apps.data && apps.data.total > BOARD_LIMIT && (
        <div className="alert alert-warning">Showing the {BOARD_LIMIT} most recently updated of {apps.data.total} applications. Filter by job or search to narrow it down.</div>
      )}

      {apps.data && view === "board" && (
        apps.data.data.length === 0 ? (
          <EmptyState title="No applications yet">Applications submitted on the Job Board land in the Applied column.</EmptyState>
        ) : (
          <div className="board">
            {PIPELINE_STAGES.map((stage) => {
              const cards = byStage.get(stage) ?? [];
              return (
                <section key={stage} className="board-col" aria-label={APPLICATION_STATUS_LABELS[stage]}>
                  <header className="board-col-head"><span>{APPLICATION_STATUS_LABELS[stage]}</span><span className="count">{cards.length}</span></header>
                  <div className="board-cards">
                    {cards.map((a) => <Card key={a.id} app={a} showJob={!jobId} onOpen={() => setParam("open", a.id)} />)}
                    {cards.length === 0 && <p className="board-empty">—</p>}
                  </div>
                </section>
              );
            })}
          </div>
        )
      )}

      {apps.data && view === "closed" && (
        closed.length === 0 ? <EmptyState title="Nobody rejected or withdrawn" /> : (
          <div className="table-card">
            <table className="table">
              <thead><tr><th>Applicant</th><th>Job</th><th>Outcome</th><th>Updated</th></tr></thead>
              <tbody>
                {closed.map((a) => (
                  <tr key={a.id} className="clickable" onClick={() => setParam("open", a.id)}>
                    <td><button type="button" className="row-link">{a.full_name}</button><span className="sub">{a.reference_code} · {a.email}</span></td>
                    <td>{a.job.title}</td>
                    <td><StageBadge status={a.status} /></td>
                    <td className="muted">{timeAgo(a.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {openId && <ApplicationDrawer id={openId} onClose={() => setParam("open", null)} onChanged={apps.reload} />}
    </>
  );
}

function Card({ app, showJob, onOpen }: { app: ApplicationCard; showJob: boolean; onOpen: () => void }) {
  return (
    <button type="button" className="app-card" onClick={onOpen}>
      <span className="app-card-top">
        <strong>{app.full_name}</strong>
        {app.rating !== null && <Stars value={app.rating} />}
      </span>
      {showJob && <span className="app-card-job">{app.job.title}</span>}
      {app.next_step_at && <span className="app-card-when">◷ {formatDateTime(app.next_step_at)}</span>}
      {app.offer_status && <OfferBadge status={app.offer_status} />}
      <span className="app-card-meta"><span className="mono">{app.reference_code}</span><span>{timeAgo(app.updated_at)}</span></span>
    </button>
  );
}
