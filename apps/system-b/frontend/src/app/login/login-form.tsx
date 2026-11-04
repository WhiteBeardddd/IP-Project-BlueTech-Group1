"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { errorText } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth";

/** Only same-site paths, so ?next= can't redirect off-site. */
function safeNext(value: string | null): string | null {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
}

export default function LoginForm() {
  const { ready, session, login } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && session) router.replace(next ?? homeFor(session));
  }, [ready, session, next, router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const signedIn = await login(String(form.get("email")), String(form.get("password")));
      router.replace(next ?? homeFor(signedIn));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand">
          <span className="brand-mark">B</span>
          <span><strong>BlueTech</strong><small>HRMS</small></span>
        </div>
        <h1>Sign in</h1>
        <p className="muted">HR staff, managers and employees. Ask an HRMS admin if you need an account.</p>
        <form className="form" onSubmit={submit}>
          <label className="field"><span>Email</span><input name="email" type="email" required autoComplete="email" autoFocus /></label>
          <label className="field"><span>Password</span><input name="password" type="password" required autoComplete="current-password" /></label>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      </section>
    </main>
  );
}
