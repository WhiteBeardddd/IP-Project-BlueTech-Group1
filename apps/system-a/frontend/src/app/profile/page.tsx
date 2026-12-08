"use client";

import type { JobBoardAccount } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorText } from "@/lib/api";
import { RequireRole, useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { Alert } from "../components/ui";

export default function ProfilePage() {
  const [deleted, setDeleted] = useState(false);
  // Unmount the role gate before signing out so its login redirect cannot override the success page.
  if (deleted) return <main className="page container narrow-page"><Alert tone="success">Your account has been deleted and its records archived.</Alert></main>;
  return (
    <RequireRole roles={["APPLICANT", "PORTAL_ADMIN"]}>
      <Profile onDeleted={() => setDeleted(true)} />
    </RequireRole>
  );
}

function Profile({ onDeleted }: { onDeleted: () => void }) {
  const { account, request, setAccount, logout } = useAuth();
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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

  async function deleteAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setDeleting(true);
    setDeleteError(null);
    try {
      await request<void>(JOB_BOARD_ROUTES.me.account, { method: "DELETE", body: { password } });
      onDeleted();
      logout();
      router.replace("/register?deleted=1");
    } catch (err) {
      setDeleteError(errorText(err));
      setDeleting(false);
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
      {account.role === "APPLICANT" && (
        <section className="panel account-deletion" aria-labelledby="delete-account-heading">
          <h2 id="delete-account-heading">Delete account</h2>
          <p>You will be signed out and lose access to this account, its applications and notifications. Your records will be archived in the backend, including recruitment records and uploaded résumés held by HR.</p>
          <p>You can sign up again with the same email, but it will be a new account. Your previous applications will not be restored. Deleting your account does not automatically withdraw applications or delete an employee account in CubeTech.</p>
          <form className="form" onSubmit={deleteAccount}>
            {deleteError && <Alert>{deleteError}</Alert>}
            <label className="field"><span className="label">Current password</span><input name="password" type="password" autoComplete="current-password" required maxLength={72} disabled={deleting} /></label>
            <label className="account-delete-confirm"><input type="checkbox" required disabled={deleting} /><span>I understand that my records will be retained as an archive and a new signup will start fresh.</span></label>
            <div className="form-actions"><button className="btn btn-danger" disabled={deleting || busy}>{deleting ? "Deleting account…" : "Delete my account"}</button></div>
          </form>
        </section>
      )}
    </main>
  );
}
