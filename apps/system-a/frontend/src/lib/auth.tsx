"use client";

import type { JobBoardAccount, JobBoardLoginResponse, JobBoardRole, RegisterApplicantDto } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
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

const STORAGE_KEY = "bluetech.jobboard.session";

interface StoredSession {
  token: string;
  account: JobBoardAccount;
  expiresAt: number;
}

interface AuthContextValue {
  /** null while restoring from storage on first render. */
  ready: boolean;
  account: JobBoardAccount | null;
  token: string | null;
  login: (email: string, password: string) => Promise<JobBoardAccount>;
  register: (body: RegisterApplicantDto) => Promise<JobBoardAccount>;
  logout: () => void;
  /** Replace the cached account after a profile update. */
  setAccount: (account: JobBoardAccount) => void;
  /** `api()` with the bearer token attached; signs out on 401/403. */
  request: <T>(path: string, opts?: Omit<RequestOptions, "token">) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as StoredSession;
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser, so restore after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSession(readStored());
    setReady(true);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setSession(null);
  }, []);

  const store = useCallback((next: StoredSession | null) => {
    try {
      if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setSession(next);
  }, []);

  const signIn = useCallback(
    (res: JobBoardLoginResponse) => {
      store({ token: res.access_token, account: res.account, expiresAt: Date.now() + res.expires_in * 1000 });
      return res.account;
    },
    [store],
  );

  const login = useCallback(
    async (email: string, password: string) =>
      signIn(await api<JobBoardLoginResponse>(JOB_BOARD_ROUTES.auth.login, { body: { email, password } })),
    [signIn],
  );

  /** Registration signs the new applicant in straight away. */
  const register = useCallback(
    async (body: RegisterApplicantDto) =>
      signIn(await api<JobBoardLoginResponse>(JOB_BOARD_ROUTES.auth.register, { body })),
    [signIn],
  );

  const setAccount = useCallback(
    (account: JobBoardAccount) => setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, account };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    }),
    [],
  );

  const token = session?.token ?? null;
  const request = useCallback(
    async <T,>(path: string, opts: Omit<RequestOptions, "token"> = {}) => {
      try {
        return await api<T>(path, { ...opts, token });
      } catch (err) {
        // Expired token, or the account was suspended: drop the session.
        if (err instanceof ApiError && (err.status === 401 || (err.status === 403 && /suspended/i.test(err.message)))) {
          logout();
        }
        throw err;
      }
    },
    [token, logout],
  );

  const account = session?.account ?? null;
  const value = useMemo<AuthContextValue>(
    () => ({ ready, account, token, login, register, logout, setAccount, request }),
    [ready, account, token, login, register, logout, setAccount, request],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export const homeFor = (role: JobBoardRole) => (role === "PORTAL_ADMIN" ? "/admin" : "/applications");

/** Renders children only for a signed-in account with one of `roles`; otherwise redirects. */
export function RequireRole({ roles, children }: { roles: JobBoardRole[]; children: ReactNode }) {
  const { ready, account } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !!account && roles.includes(account.role);

  useEffect(() => {
    if (!ready) return;
    if (!account) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (!allowed) router.replace(homeFor(account.role));
  }, [ready, account, allowed, router, pathname]);

  if (!ready || !allowed) return <main className="page"><div className="skeleton-block" aria-label="Loading" /></main>;
  return <>{children}</>;
}
