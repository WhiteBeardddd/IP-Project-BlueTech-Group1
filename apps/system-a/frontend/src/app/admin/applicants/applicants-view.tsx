"use client";

import type { AccountStatus, ApplicantSummary, Paginated } from "@bluetech/shared";
import { buildPath, JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Alert, EmptyState, LoadError } from "../../components/ui";
import HrmsStatusCheckPanel from "./hrms-status-check";

export default function ApplicantsView() {
  const { request } = useAuth();
  const initial = (useSearchParams().get("status") as AccountStatus | null) ?? "";
  const [status, setStatus] = useState<AccountStatus | "">(initial);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const list = useResource(
    () => request<Paginated<ApplicantSummary>>(JOB_BOARD_ROUTES.admin.accounts, { query: { status, search, page, pageSize: 20 } }),
    [status, search, page],
  );

  async function setAccountStatus(a: ApplicantSummary, next: AccountStatus) {
    if (next === "SUSPENDED" && !confirm(`Suspend ${a.full_name}? They won’t be able to sign in or apply. Applications already in the HRMS are not affected.`)) return;
    setBusy(a.id);
    setError(null);
    try {
      await request(buildPath(JOB_BOARD_ROUTES.admin.accountStatus, { id: a.id }), { method: "PUT", body: { status: next } });
      list.reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  const data = list.data;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <>
      <header className="page-head">
        <h1>Applicant accounts</h1>
        <p className="section-lede">Suspend accounts that misuse the portal. To review someone’s application, use the HRMS.</p>
      </header>
      <HrmsStatusCheckPanel />
      <div className="filters">
        <label className="filter-search"><span className="sr-only">Search</span><input type="search" placeholder="Name or email" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></label>
        <label className="filter-select"><span className="sr-only">Status</span>
          <select value={status} onChange={(e) => { setStatus(e.target.value as AccountStatus | ""); setPage(1); }} aria-label="Status">
            <option value="">All accounts</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option>
          </select>
        </label>
      </div>
      {error && <Alert>{error}</Alert>}
      {list.error && <LoadError error={list.error} onRetry={list.reload} />}
      {data && (data.data.length === 0 ? <EmptyState title="No accounts match" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Applicant</th><th className="num">Applications</th><th>Joined</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.data.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.full_name}</strong><span className="sub">{a.email}{a.contact_number ? `, ${a.contact_number}` : ""}</span></td>
                  <td className="num">{a.application_count}</td>
                  <td>{formatDate(a.created_at)}</td>
                  <td>{a.last_login_at ? timeAgo(a.last_login_at) : "Never"}</td>
                  <td><span className={`pill ${a.status === "ACTIVE" ? "pill-good" : "pill-closed"}`}>{a.status === "ACTIVE" ? "Active" : "Suspended"}</span></td>
                  <td className="actions-cell">
                    <button className={`text-link${a.status === "ACTIVE" ? " danger" : ""}`} disabled={busy === a.id} onClick={() => setAccountStatus(a, a.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE")}>
                      {a.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
        </div>
      ))}
    </>
  );
}
