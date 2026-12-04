"use client";

import type { HrmsPermission, HrmsSession, LoginResponse } from "@bluetech/shared";
import { hasPermission, HRMS_ROUTES } from "@bluetech/shared";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError, type RequestOptions } from "./api";

const STORAGE_KEY = "bluetech.hrms.session";

interface StoredSession {
  token: string;
  session: HrmsSession;
  expiresAt: number;
}

interface AuthContextValue {
  ready: boolean;
  session: HrmsSession | null;
  login: (email: string, password: string) => Promise<HrmsSession>;
  logout: () => void;
  /** Replace the session after the server returns a fresh one (e.g. after a password change). */
  updateSession: (session: HrmsSession) => void;
  /** Whether the signed-in role holds `permission` (mirrors the backend's checks). */
  can: (permission: HrmsPermission) => boolean;
  /** `api()` with the bearer token attached; signs out on 401. */
  request: <T>(path: string, opts?: Omit<RequestOptions, "token">) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredSession;
    return stored.expiresAt > Date.now() ? stored : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useState<StoredSession | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser, so restore after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStored(readStored());
    setReady(true);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setStored(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<LoginResponse>(HRMS_ROUTES.auth.login, { body: { email, password } });
    const next: StoredSession = { token: res.access_token, session: res.session, expiresAt: Date.now() + res.expires_in * 1000 };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    setStored(next);
    return res.session;
  }, []);

  const updateSession = useCallback((session: HrmsSession) => {
    setStored((prev) => {
      if (!prev) return prev;
      const next = { ...prev, session };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const token = stored?.token ?? null;
  const request = useCallback(
    async <T,>(path: string, opts: Omit<RequestOptions, "token"> = {}) => {
      try {
        return await api<T>(path, { ...opts, token });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) logout();
        throw err;
      }
    },
    [token, logout],
  );

  const session = stored?.session ?? null;
  const role = session?.role ?? null;
  const can = useCallback((permission: HrmsPermission) => !!role && hasPermission(role, permission), [role]);

  const value = useMemo<AuthContextValue>(
    () => ({ ready, session, login, logout, updateSession, can, request }),
    [ready, session, login, logout, updateSession, can, request],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Where a role lands after signing in. */
export function homeFor(session: HrmsSession): string {
  if (session.user.must_change_password) return PASSWORD_PATH;
  if (hasPermission(session.role, "viewDashboard")) return "/";
  if (hasPermission(session.role, "manageApplicants")) return "/applicants";
  return "/me";
}

export const PASSWORD_PATH = "/account/password";

/** Redirects to /login when signed out, and away from pages the role can't use. */
export function RequireAuth({ permission, children }: { permission?: HrmsPermission; children: ReactNode }) {
  const { ready, session, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // New hires sign in with a temporary password and must replace it first.
  const mustChange = !!session?.user.must_change_password && pathname !== PASSWORD_PATH;
  const allowed = !!session && !mustChange && (!permission || can(permission));

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (mustChange) router.replace(PASSWORD_PATH);
    else if (!allowed) router.replace(homeFor(session));
  }, [ready, session, allowed, mustChange, router, pathname]);

  if (!ready || !allowed) return <div className="page-loading">Loading…</div>;
  return <>{children}</>;
}
