"use client";

import type { HrmsStatusCheck } from "@bluetech/shared";
import { buildPath, JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useState, type FormEvent } from "react";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { Alert } from "../../components/ui";

/**
 * Looks up one application's live status in the HRMS and compares it with the
 * Job Board's own copy, so an admin can spot updates that haven't arrived yet.
 */
export default function HrmsStatusCheckPanel() {
  const { request } = useAuth();
  const [code, setCode] = useState("");
  const [result, setResult] = useState<HrmsStatusCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function check(e: FormEvent) {
    e.preventDefault();
    const referenceCode = code.trim();
    if (!referenceCode) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await request<HrmsStatusCheck>(buildPath(JOB_BOARD_ROUTES.admin.hrmsStatus, { referenceCode })));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel hrms-check" aria-labelledby="hrms-check-heading">
      <h2 id="hrms-check-heading">Check HRMS status</h2>
      <p className="hint">Enter an application’s reference code to compare what the Job Board shows with what HR has right now.</p>
      <form className="hrms-check-form" onSubmit={check}>
        <label className="field">
          <span className="sr-only">Reference code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BT-7KQ2MX" maxLength={32} autoComplete="off" spellCheck={false} required />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || !code.trim()}>{busy ? "Checking…" : "Check"}</button>
      </form>

      {error && <Alert>{error}</Alert>}

      {result && (
        <div className="hrms-check-result" aria-live="polite">
          <dl className="hrms-check-compare">
            <div>
              <dt>Job Board shows</dt>
              <dd>
                {result.job_board ? (
                  <>
                    <span className="pill pill-neutral">{result.job_board.status_label}</span>
                    <span className="sub">{result.job_board.job_title}, last updated {timeAgo(result.job_board.last_synced_at)}</span>
                  </>
                ) : (
                  <span className="sub">Not on the Job Board</span>
                )}
              </dd>
            </div>
            <div>
              <dt>HR has</dt>
              <dd>
                <span className="pill pill-progress">{result.hrms.status_label}</span>
                <span className="sub">Changed {timeAgo(result.hrms.updated_at)}</span>
              </dd>
            </div>
          </dl>
          {result.in_sync ? (
            <Alert tone="success">Up to date. The Job Board matches the HRMS for {result.reference_code}.</Alert>
          ) : (
            <Alert tone="warning">
              Out of date. HR has moved {result.reference_code} to {result.hrms.status_label}, but the Job Board
              {result.job_board ? ` still shows ${result.job_board.status_label}` : " has no copy of it yet"}. The update is
              probably still on its way.
            </Alert>
          )}
        </div>
      )}
    </section>
  );
}
