"use client";

import type { HrmsSession } from "@bluetech/shared";
import { HRMS_ROUTES } from "@bluetech/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/ui";
import { errorText } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth";

export default function ChangePasswordPage() {
  const { request, session, updateSession } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const forced = !!session?.user.must_change_password;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = String(form.get("new_password"));
    if (next !== form.get("confirm")) return setError("The new passwords don’t match.");
    setSaving(true);
    setError(null);
    try {
      const fresh = await request<HrmsSession>(HRMS_ROUTES.auth.changePassword, {
        body: { current_password: form.get("current_password"), new_password: next },
      });
      updateSession(fresh);
      router.replace(homeFor(fresh));
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title={forced ? "Set your password" : "Change password"} subtitle={forced ? "You signed in with a temporary password. Choose your own before continuing." : undefined} />
      <form className="card form narrow" onSubmit={submit}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <label className="field"><span>{forced ? "Temporary password" : "Current password"}</span><input name="current_password" type="password" autoComplete="current-password" required /></label>
        <label className="field"><span>New password</span><input name="new_password" type="password" autoComplete="new-password" minLength={8} required /><small className="muted">At least 8 characters.</small></label>
        <label className="field"><span>Confirm new password</span><input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
        <div className="form-actions"><button className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save password"}</button></div>
      </form>
    </>
  );
}
