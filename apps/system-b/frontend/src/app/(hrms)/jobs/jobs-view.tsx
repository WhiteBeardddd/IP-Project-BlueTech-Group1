"use client";

import type { CreateJobDto, Job, JobStatus, Paginated, ScreeningQuestion } from "@bluetech/shared";
import { buildPath, EMPLOYMENT_TYPES, HRMS_ROUTES, WORK_SETUPS } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Drawer, EmptyState, JobStatusBadge, LoadState, PageHeader, Pager } from "@/components/ui";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, salaryRange, timeAgo } from "@/lib/format";
import { useDepartments } from "@/lib/use-departments";
import { useResource } from "@/lib/use-resource";

const TABS: { status: JobStatus | ""; label: string }[] = [
  { status: "OPEN", label: "Open" },
  { status: "DRAFT", label: "Drafts" },
  { status: "CLOSED", label: "Closed" },
  { status: "", label: "All" },
];

export default function JobsView() {
  const { request } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const editing = params.get("edit") ?? (params.get("new") ? "new" : null);
  const [status, setStatus] = useState<JobStatus | "">("OPEN");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const list = useResource(
    () => request<Paginated<Job>>(HRMS_ROUTES.jobs, { query: { status, search, page, pageSize: 20 } }),
    [status, search, page],
  );
  const open = (id: string | null) => router.replace(id ? `${pathname}?${id === "new" ? "new=1" : `edit=${id}`}` : pathname, { scroll: false });

  return (
    <>
      <PageHeader title="Job postings" subtitle="Open jobs appear on the Job Board within seconds. Drafts stay private until you publish them.">
        <button className="btn btn-primary" onClick={() => open("new")}>New job posting</button>
      </PageHeader>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.label} role="tab" aria-selected={status === t.status} className={`tab${status === t.status ? " active" : ""}`} onClick={() => { setStatus(t.status); setPage(1); }}>{t.label}</button>
        ))}
      </div>
      <div className="toolbar">
        <input className="input search" type="search" placeholder="Search title or department" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search jobs" />
      </div>

      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (list.data.data.length === 0 ? (
        <EmptyState title={status === "OPEN" ? "No open jobs" : "Nothing here"}>
          {status === "OPEN" ? "Create a posting and publish it to start receiving applications from the Job Board." : "Try another tab or search."}
        </EmptyState>
      ) : (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Job</th><th>Status</th><th className="num">Applicants</th><th>Posted</th><th>Closes</th><th /></tr></thead>
            <tbody>
              {list.data.data.map((job) => (
                <tr key={job.id} className="clickable" onClick={() => open(job.id)}>
                  <td>
                    <button type="button" className="row-link" onClick={(e) => { e.stopPropagation(); open(job.id); }}>{job.title}</button>
                    <span className="sub">{job.department} · {job.location} · {job.work_setup} · {job.employment_type}</span>
                  </td>
                  <td><JobStatusBadge status={job.status} /></td>
                  <td className="num">{job.active_count} <span className="muted">/ {job.applicant_count}</span></td>
                  <td className="muted">{job.published_at ? timeAgo(job.published_at) : "—"}</td>
                  <td className="muted">{formatDate(job.closes_at)}</td>
                  <td className="align-right">
                    <Link className="link" href={`/applicants?job=${job.id}`} onClick={(e) => e.stopPropagation()}>Applicants →</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      ))}

      {editing && <JobDrawer id={editing === "new" ? null : editing} onClose={() => open(null)} onSaved={list.reload} />}
    </>
  );
}

function JobDrawer({ id, onClose, onSaved }: { id: string | null; onClose: () => void; onSaved: () => void }) {
  const { request, can } = useAuth();
  const departments = useDepartments();
  const job = useResource(() => (id ? request<Job>(buildPath(HRMS_ROUTES.job, { id })) : Promise.resolve(null)), [id]);
  const [questions, setQuestions] = useState<ScreeningQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const j = job.data;
  const qs = questions ?? j?.screening_questions ?? [];

  async function save(e: FormEvent<HTMLFormElement>, publish = false) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const lines = (name: string) => String(f.get(name) ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    const num = (name: string) => (f.get(name) ? Number(f.get(name)) : null);
    const body: CreateJobDto = {
      title: String(f.get("title")).trim(),
      department: String(f.get("department")),
      location: String(f.get("location")).trim(),
      work_setup: f.get("work_setup") as CreateJobDto["work_setup"],
      employment_type: f.get("employment_type") as CreateJobDto["employment_type"],
      summary: String(f.get("summary") ?? "").trim(),
      description: String(f.get("description")).trim(),
      responsibilities: lines("responsibilities"),
      requirements: lines("requirements"),
      salary_min: num("salary_min"),
      salary_max: num("salary_max"),
      openings: Number(f.get("openings") || 1),
      closes_at: String(f.get("closes_at") || "") || null,
      screening_questions: qs.filter((q) => q.prompt.trim()).map((q) => ({ ...q, prompt: q.prompt.trim() })),
    };
    setBusy(true);
    setError(null);
    try {
      const saved = id
        ? await request<Job>(buildPath(HRMS_ROUTES.job, { id }), { method: "PATCH", body })
        : await request<Job>(HRMS_ROUTES.jobs, { body });
      if (publish && saved.status !== "OPEN") {
        await request(buildPath(HRMS_ROUTES.jobStatus, { id: saved.id }), { method: "PUT", body: { status: "OPEN" } });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: JobStatus) {
    if (!id) return;
    if (status === "CLOSED" && !confirm("Close this job? It disappears from the Job Board; applicants already in the pipeline stay.")) return;
    setBusy(true);
    setError(null);
    try {
      job.setData(await request<Job>(buildPath(HRMS_ROUTES.jobStatus, { id }), { method: "PUT", body: { status } }));
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!id || !confirm("Delete this job posting? This cannot be undone.")) return;
    setBusy(true);
    try {
      await request(buildPath(HRMS_ROUTES.job, { id }), { method: "DELETE" });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const loading = !!id && job.loading && !j;
  const formId = "job-form";
  const publishNext = useRef(false);

  return (
    <Drawer
      title={id ? (j?.title ?? "Job posting") : "New job posting"}
      subtitle={j ? <><JobStatusBadge status={j.status} /> {j.applicant_count} applicants</> : "Saved as a draft until you publish it."}
      onClose={onClose}
      footer={!loading && (
        <>
          <div className="actions">
            {j?.status === "OPEN" && <button type="button" className="btn btn-danger-ghost" disabled={busy} onClick={() => setStatus("CLOSED")}>Close job</button>}
            {j?.status === "CLOSED" && <button type="button" className="btn" disabled={busy} onClick={() => setStatus("OPEN")}>Reopen</button>}
            {j && j.applicant_count === 0 && can("deleteHrRecords") && <button type="button" className="link danger" disabled={busy} onClick={remove}>Delete</button>}
          </div>
          <div className="actions">
            <button type="submit" form={formId} className="btn" disabled={busy}>{id ? "Save changes" : "Save draft"}</button>
            {j?.status !== "OPEN" && <button type="submit" form={formId} className="btn btn-primary" disabled={busy} onClick={() => { publishNext.current = true; }}>{id ? "Save & publish" : "Publish"}</button>}
          </div>
        </>
      )}
    >
      <LoadState loading={loading} error={job.error} onRetry={job.reload} />
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {!loading && (
        <form id={formId} key={j?.id ?? "new"} className="form" onSubmit={(e) => { const p = publishNext.current; publishNext.current = false; void save(e, p); }}>
          <label className="field"><span>Title</span><input name="title" required maxLength={150} defaultValue={j?.title} placeholder="e.g. Payroll Specialist" /></label>
          <div className="form-row">
            <label className="field"><span>Department</span>
              <select name="department" required defaultValue={j?.department ?? ""}>
                <option value="" disabled>Choose…</option>
                {[...new Set([...(j ? [j.department] : []), ...departments])].map((d) => <option key={d}>{d}</option>)}
              </select>
            </label>
            <label className="field"><span>Location</span><input name="location" required defaultValue={j?.location ?? "Makati City"} /></label>
          </div>
          <div className="form-row three">
            <label className="field"><span>Work setup</span><select name="work_setup" defaultValue={j?.work_setup ?? "On-site"}>{WORK_SETUPS.map((w) => <option key={w}>{w}</option>)}</select></label>
            <label className="field"><span>Type</span><select name="employment_type" defaultValue={j?.employment_type ?? "Full-time"}>{EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="field"><span>Openings</span><input name="openings" type="number" min={1} max={100} defaultValue={j?.openings ?? 1} /></label>
          </div>
          <div className="form-row three">
            <label className="field"><span>Salary from (₱/mo)</span><input name="salary_min" type="number" min={0} step="0.01" defaultValue={j?.salary_min ?? ""} /></label>
            <label className="field"><span>Salary to (₱/mo)</span><input name="salary_max" type="number" min={0} step="0.01" defaultValue={j?.salary_max ?? ""} /></label>
            <label className="field"><span>Closes on</span><input name="closes_at" type="date" defaultValue={j?.closes_at ?? ""} /></label>
          </div>
          {j && salaryRange(j.salary_min, j.salary_max) && <p className="muted small">Shown to applicants as {salaryRange(j.salary_min, j.salary_max)}.</p>}
          <label className="field"><span>Summary</span><input name="summary" maxLength={300} defaultValue={j?.summary} placeholder="One line for the job list" /></label>
          <label className="field"><span>Description</span><textarea name="description" required rows={5} defaultValue={j?.description} /></label>
          <label className="field"><span>Responsibilities</span><textarea name="responsibilities" rows={4} defaultValue={j?.responsibilities.join("\n")} /><small className="muted">One per line.</small></label>
          <label className="field"><span>Requirements</span><textarea name="requirements" rows={4} defaultValue={j?.requirements.join("\n")} /><small className="muted">One per line.</small></label>

          <fieldset className="fieldset">
            <legend>Screening questions</legend>
            <p className="muted small">Applicants answer these on the Job Board when they apply.</p>
            {qs.map((q, i) => (
              <div key={q.id} className="question-row">
                <input className="input" value={q.prompt} placeholder="e.g. How many years of payroll experience do you have?" aria-label={`Question ${i + 1}`} onChange={(e) => setQuestions(qs.map((x) => (x.id === q.id ? { ...x, prompt: e.target.value } : x)))} />
                <label className="check"><input type="checkbox" checked={q.required} onChange={(e) => setQuestions(qs.map((x) => (x.id === q.id ? { ...x, required: e.target.checked } : x)))} /> Required</label>
                <button type="button" className="link danger" onClick={() => setQuestions(qs.filter((x) => x.id !== q.id))}>Remove</button>
              </div>
            ))}
            {qs.length < 10 && <button type="button" className="btn btn-sm" onClick={() => setQuestions([...qs, { id: crypto.randomUUID(), prompt: "", required: true }])}>Add question</button>}
          </fieldset>
        </form>
      )}
    </Drawer>
  );
}
