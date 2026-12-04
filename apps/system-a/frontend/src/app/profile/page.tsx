"use client";

import type { JobBoardAccount } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useState, type FormEvent } from "react";
import { errorText } from "@/lib/api";
import { RequireRole, useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { Alert } from "../components/ui";

export default function ProfilePage() {
  return (
    <RequireRole roles={["APPLICANT", "PORTAL_ADMIN"]}>
      <Profile />
    </RequireRole>
  );
}

function Profile() {
  const { account, request, setAccount } = useAuth();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!account) return null;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim() || null;
    setBusy(true);
    setMsg(null);
    try {
      setAccount(await request<JobBoardAccount>(JOB_BOARD_ROUTES.me.profile, {
        method: "PATCH",
        body: { full_name: text("full_name") ?? "", contact_number: text("contact_number"), headline: text("headline"), location: text("location") },
      }));
      setMsg({ ok: true, text: "Profile saved. New applications use these details." });
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page container narrow-page">
      <header className="page-head">
        <h1>Your profile</h1>
        <p className="section-lede">{account.email}. Member since {formatDate(account.created_at)}.</p>
      </header>
      <form className="form panel" onSubmit={save}>
        {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        <label className="field"><span className="label">Full name</span><input name="full_name" required maxLength={150} defaultValue={account.full_name} autoComplete="name" /></label>
        <div className="form-row">
          <label className="field"><span className="label">Mobile number</span><input name="contact_number" type="tel" maxLength={50} defaultValue={account.contact_number ?? ""} autoComplete="tel" /></label>
          <label className="field"><span className="label">City</span><input name="location" maxLength={120} defaultValue={account.location ?? ""} placeholder="e.g. Quezon City" /></label>
        </div>
        <label className="field"><span className="label">Headline</span><input name="headline" maxLength={150} defaultValue={account.headline ?? ""} placeholder="e.g. Payroll specialist with 4 years in BPO" /></label>
        <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></div>
      </form>
    </main>
  );
}
