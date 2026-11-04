"use client";

import type {
  ApproveCandidateDto,
  ApproveCandidateResponse,
  Candidate,
  CandidateReviewStatus,
  Paginated,
} from "@bluetech/shared";
import { buildPath, CANDIDATE_REVIEW_STATUSES, EMPLOYMENT_STATUSES, HRMS_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CandidateBadge, Drawer, Facts, LoadState, PageHeader, Pager, Section } from "@/components/ui";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, money } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function CandidatesView() {
  const { request } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const openId = useSearchParams().get("open");
  const [status, setStatus] = useState<CandidateReviewStatus>("Pending Review");
  const [page, setPage] = useState(1);

  const list = useResource(
    () => request<Paginated<Candidate>>(HRMS_ROUTES.candidates, { query: { status, page, pageSize: 20 } }),
    [status, page],
  );
  const open = (id: string | null) => router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });

  return (
    <>
      <PageHeader title="Candidates" subtitle="Applicants recommended for hire by the Job Board. Approving one creates their employee record and starting salary." />
      <div className="tabs" role="tablist">
        {CANDIDATE_REVIEW_STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={status === s} className={`tab${status === s ? " active" : ""}`} onClick={() => { setStatus(s); setPage(1); }}>{s}</button>
        ))}
      </div>

      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Candidate</th><th>Position</th><th>Offer</th><th>Recommended</th><th>Status</th></tr></thead>
            <tbody>
              {list.data.data.length === 0 && <tr><td colSpan={5} className="empty">{status === "Pending Review" ? "No candidates waiting for review." : `No ${status.toLowerCase()} candidates.`}</td></tr>}
              {list.data.data.map((c) => (
                <tr key={c.id} className="clickable" onClick={() => open(c.id)}>
                  <td><button className="row-link" onClick={(e) => { e.stopPropagation(); open(c.id); }}>{c.full_name}</button><span className="sub">{c.source_reference_code}</span></td>
                  <td>{c.position}<span className="sub">{c.department}</span></td>
                  <td className="num">{money(c.offered_basic_salary)}</td>
                  <td>{formatDate(c.recommended_at)}</td>
                  <td><CandidateBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}

      {openId && <CandidateDrawer id={openId} onClose={() => open(null)} onReviewed={list.reload} />}
    </>
  );
}

function CandidateDrawer({ id, onClose, onReviewed }: { id: string; onClose: () => void; onReviewed: () => void }) {
  const { request, can } = useAuth();
  const candidate = useResource(() => request<Candidate>(buildPath(HRMS_ROUTES.candidate, { id })), [id]);
  const [mode, setMode] = useState<"view" | "approve" | "reject">("view");
  const [approved, setApproved] = useState<ApproveCandidateResponse | null>(null);
  const c = candidate.data;

  return (
    <Drawer title={c?.full_name ?? "Candidate"} subtitle={c && <>{c.source_reference_code} · <CandidateBadge status={c.status} /></>} onClose={onClose}>
      <LoadState loading={candidate.loading && !c} error={candidate.error} onRetry={candidate.reload} />
      {approved && (
        <div className="alert alert-success" role="status">
          <strong>{approved.employee.full_name} is now {approved.employee.employee_id}.</strong> Their employee record and starting salary ({money(approved.salary.net_salary)} net / month) were created.{" "}
          <Link className="link" href={`/employees?open=${approved.employee.id}`}>Open employee →</Link>
        </div>
      )}
      {c && (
        <>
          <Section title="Applicant">
            <Facts items={[
              ["Email", <a key="e" href={`mailto:${c.email}`}>{c.email}</a>],
              ["Contact", c.contact_number],
              ["Resume", c.resume_url ? <a key="r" href={c.resume_url} target="_blank" rel="noopener noreferrer">Open resume ↗</a> : "—"],
              ["Recommended", formatDateTime(c.recommended_at)],
            ]} />
          </Section>
          <Section title="Offer accepted">
            <Facts items={[
              ["Position", c.position],
              ["Department", c.department],
              ["Basic salary", money(c.offered_basic_salary)],
              ["Allowance", money(c.offered_allowance)],
              ["Start date", formatDate(c.proposed_start_date)],
              ["Recruiter", c.recruiter_name ? `${c.recruiter_name} (${c.recruiter_email})` : "—"],
            ]} />
            {c.notes && <p className="note">{c.notes}</p>}
          </Section>

          {c.status !== "Pending Review" && (
            <Section title="Review">
              <Facts items={[["Decision", c.status], ["Reviewed", formatDateTime(c.reviewed_at)], ["Notes", c.review_notes]]} />
              {c.employee_id && <Link className="link" href={`/employees?open=${c.employee_id}`}>Open employee record →</Link>}
            </Section>
          )}

          {c.status === "Pending Review" && can("reviewCandidates") && (
            mode === "approve" ? (
              <ApproveForm candidate={c} onCancel={() => setMode("view")} onDone={(res) => { setApproved(res); candidate.setData(res.candidate); setMode("view"); onReviewed(); }} />
            ) : mode === "reject" ? (
              <RejectForm candidate={c} onCancel={() => setMode("view")} onDone={(updated) => { candidate.setData(updated); setMode("view"); onReviewed(); }} />
            ) : (
              <div className="form-actions">
                <button className="btn btn-primary" onClick={() => setMode("approve")}>Approve &amp; onboard</button>
                <button className="btn" onClick={() => setMode("reject")}>Reject</button>
              </div>
            )
          )}
          {c.status === "Pending Review" && !can("reviewCandidates") && <p className="muted">Waiting for an HR Manager to approve or reject.</p>}
        </>
      )}
    </Drawer>
  );
}

function ApproveForm({ candidate: c, onCancel, onDone }: { candidate: Candidate; onCancel: () => void; onDone: (r: ApproveCandidateResponse) => void }) {
  const { request } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const body: ApproveCandidateDto = {
      position: text("position"),
      department: text("department"),
      date_hired: text("date_hired") || undefined,
      employment_status: f.get("employment_status") as ApproveCandidateDto["employment_status"],
      basic_salary: Number(f.get("basic_salary")),
      allowance: Number(f.get("allowance") || 0),
      review_notes: text("review_notes") || undefined,
    };
    setBusy(true);
    setError(null);
    try {
      onDone(await request<ApproveCandidateResponse>(buildPath(HRMS_ROUTES.approveCandidate, { id: c.id }), { body }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Section title="Approve & onboard">
      <p className="muted">Pre-filled from the accepted offer. Adjust anything before creating the employee.</p>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <label className="field"><span>Position</span><input name="position" required defaultValue={c.position} /></label>
          <label className="field"><span>Department</span><input name="department" required defaultValue={c.department} /></label>
        </div>
        <div className="form-row">
          <label className="field"><span>Date hired</span><input name="date_hired" type="date" defaultValue={c.proposed_start_date ?? ""} /></label>
          <label className="field"><span>Employment status</span><select name="employment_status" defaultValue="Probationary">{EMPLOYMENT_STATUSES.filter((s) => s !== "Resigned" && s !== "Terminated").map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        <div className="form-row">
          <label className="field"><span>Basic salary (₱)</span><input name="basic_salary" type="number" min={0} step="0.01" required defaultValue={c.offered_basic_salary} /></label>
          <label className="field"><span>Allowance (₱)</span><input name="allowance" type="number" min={0} step="0.01" defaultValue={c.offered_allowance} /></label>
        </div>
        <label className="field"><span>Notes (optional)</span><textarea name="review_notes" rows={2} maxLength={5000} /></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Creating employee…" : "Approve & create employee"}</button>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Section>
  );
}

function RejectForm({ candidate: c, onCancel, onDone }: { candidate: Candidate; onCancel: () => void; onDone: (c: Candidate) => void }) {
  const { request } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const notes = String(new FormData(event.currentTarget).get("review_notes") ?? "").trim();
    setBusy(true);
    setError(null);
    try {
      onDone(await request<Candidate>(buildPath(HRMS_ROUTES.rejectCandidate, { id: c.id }), { body: { review_notes: notes } }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Section title="Reject candidate">
      <form className="form" onSubmit={submit}>
        <label className="field"><span>Reason (required)</span><textarea name="review_notes" rows={3} required maxLength={5000} /></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-actions">
          <button className="btn btn-danger" disabled={busy}>{busy ? "Rejecting…" : "Reject candidate"}</button>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Section>
  );
}
