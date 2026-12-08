"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, errorText } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth";
import { Alert } from "./ui";

/** Only follow same-site relative paths after signing in. */
function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
}

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { ready, account, login, register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && account) router.replace(next ?? homeFor(account.role));
  }, [ready, account, router, next]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    setBusy(true);
    setError(null);
    try {
      const signedIn = mode === "login"
        ? await login(email, password)
        : await register({
            email,
            password,
            full_name: String(f.get("full_name")).trim(),
            contact_number: String(f.get("contact_number") ?? "").trim() || null,
          });
      router.replace(next ?? homeFor(signedIn.role));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "An account with this email already exists. Sign in instead." : errorText(err));
      setBusy(false);
    }
  }

  const otherHref = `${mode === "login" ? "/register" : "/login"}${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <main className="auth">
      <div className="auth-card">
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="section-lede">
          {mode === "login" ? "Sign in to apply and check on your applications." : "One account for every BlueTech role you apply to."}
        </p>
        <form className="form" onSubmit={submit}>
          {mode === "register" && params.get("deleted") === "1" && <Alert tone="success">Your account has been deleted and its records archived. You can create a fresh account using the same email.</Alert>}
          {error && <Alert>{error}</Alert>}
          {mode === "register" && (
            <label className="field"><span className="label">Full name</span><input name="full_name" autoComplete="name" required maxLength={150} /></label>
          )}
          <label className="field"><span className="label">Email</span><input name="email" type="email" autoComplete="email" required /></label>
          {mode === "register" && (
            <label className="field"><span className="label">Mobile number <span className="optional">(optional)</span></span><input name="contact_number" type="tel" autoComplete="tel" placeholder="09XX XXX XXXX" /></label>
          )}
          <label className="field">
            <span className="label">Password</span>
            <input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 8 : 1} />
            {mode === "register" && <small className="hint">At least 8 characters.</small>}
          </label>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        <p className="auth-switch">
          {mode === "login" ? "New to BlueTech Careers?" : "Already have an account?"}{" "}
          <Link className="text-link" href={otherHref}>{mode === "login" ? "Create an account" : "Sign in"}</Link>
        </p>
      </div>
    </main>
  );
}
