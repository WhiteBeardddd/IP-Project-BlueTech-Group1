"use client";

import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth";

export default function LoginForm() {
  const { ready, account, login } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<string | null>(null);

  useEffect(() => {
    if (ready && account) router.replace(homeFor(account.role));
  }, [ready, account, router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        const signedIn = await login(email, password);
        router.replace(homeFor(signedIn.role));
      } else {
        const res = await api<{ message: string }>(JOB_BOARD_ROUTES.auth.registerRecruiter, {
          body: {
            email,
            password,
            full_name: String(form.get("full_name")),
            company_name: String(form.get("company_name")),
          },
        });
        setRegistered(res.message);
        setMode("login");
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="main-content auth-page">
      <section className="auth-card">
        <div className="intro-kicker"><span /> FOR RECRUITERS</div>
        <h1>{mode === "login" ? "Sign in" : "Create a recruiter account"}</h1>
        <p className="muted-note">
          {mode === "login" ? "Post jobs and manage your applicants. Admins sign in here too." : "An admin reviews new accounts before you can post jobs."}
        </p>
        {registered && mode === "login" && <div className="notice success-notice" role="status">{registered}</div>}
        <form className="form-stack" onSubmit={submit}>
          {mode === "register" && (
            <>
              <label className="field"><span>Full name</span><input name="full_name" required maxLength={200} autoComplete="name" /></label>
              <label className="field"><span>Company</span><input name="company_name" required maxLength={200} autoComplete="organization" /></label>
            </>
          )}
          <label className="field"><span>Email</span><input name="email" type="email" required autoComplete="email" /></label>
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" required minLength={mode === "register" ? 8 : 1} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "register" && <small className="hint">At least 8 characters.</small>}
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="search-button wide" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        <p className="switch-mode">
          {mode === "login" ? "New recruiter? " : "Already have an account? "}
          <button type="button" className="link-button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); setRegistered(null); }}>
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </section>
    </main>
  );
}
