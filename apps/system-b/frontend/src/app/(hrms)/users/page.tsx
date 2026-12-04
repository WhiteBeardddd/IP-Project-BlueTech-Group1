"use client";

import type { HrmsRole, Paginated, User } from "@bluetech/shared";
import { buildPath, HRMS_ROLES, HRMS_ROUTES } from "@bluetech/shared";
import { useState } from "react";
import { Drawer, LoadState, PageHeader, Pager } from "@/components/ui";
import { ApiError, errorText } from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatDate, ROLE_LABELS } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

export default function UsersPage() {
  return (
    <RequireAuth permission="manageUsers">
      <UsersView />
    </RequireAuth>
  );
}

function UsersView() {
  const { request, session } = useAuth();
  const [role, setRole] = useState<HrmsRole | "">("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useResource(() => request<Paginated<User>>(HRMS_ROUTES.users, { query: { role, page, pageSize: 25 } }), [role, page]);

  async function changeRole(user: User, next: HrmsRole) {
    setError(null);
    try {
      await request(buildPath(HRMS_ROUTES.user, { id: user.id }), { method: "PATCH", body: { role: next } });
      list.reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function remove(user: User) {
    if (!window.confirm(`Delete the account ${user.email}? They won’t be able to sign in. Employee records are not affected.`)) return;
    setError(null);
    try {
      await request(buildPath(HRMS_ROUTES.user, { id: user.id }), { method: "DELETE" });
      list.reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <PageHeader title="Users & roles" subtitle="Sign-in accounts. An Employee account is linked to an employee record by email.">
        <button className="btn btn-primary" onClick={() => setCreating(true)}>+ New user</button>
      </PageHeader>
      <div className="toolbar">
        <select className="input" value={role} onChange={(e) => { setRole(e.target.value as HrmsRole | ""); setPage(1); }} aria-label="Filter by role">
          <option value="">All roles</option>
          {HRMS_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <LoadState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && (
        <div className="table-card">
          <table className="table">
            <thead><tr><th>Email</th><th>Role</th><th>Created</th><th /></tr></thead>
            <tbody>
              {list.data.data.map((u) => {
                const self = u.id === session?.user.id;
                return (
                  <tr key={u.id}>
                    <td>{u.full_name ? <><strong>{u.full_name}</strong><span className="sub">{u.email}{self ? " · You" : ""}{u.must_change_password ? " · temporary password" : ""}</span></> : <>{u.email}{self && <span className="sub">You</span>}</>}</td>
                    <td>
                      <select className="input input-sm" value={u.role} disabled={self} title={self ? "You can’t change your own role" : undefined} onChange={(e) => changeRole(u, e.target.value as HrmsRole)} aria-label={`Role for ${u.email}`}>
                        {HRMS_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                      </select>
                    </td>
                    <td>{formatDate(u.created_at)}</td>
                    <td className="align-right">{!self && <button className="link danger" onClick={() => remove(u)}>Delete</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pager page={list.data} onPage={setPage} />
        </div>
      )}
      {creating && <NewUserDrawer onClose={() => setCreating(false)} onCreated={() => { setCreating(false); list.reload(); }} />}
    </>
  );
}

function NewUserDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { request } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await request(HRMS_ROUTES.users, { body: { email: String(f.get("email")), full_name: String(f.get("full_name") ?? "").trim() || undefined, password: String(f.get("password")), role: f.get("role") } });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "An account with this email already exists." : errorText(err));
      setBusy(false);
    }
  }

  return (
    <Drawer title="New user" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field"><span>Full name</span><input name="full_name" autoComplete="off" /></label>
        <label className="field"><span>Email</span><input name="email" type="email" required autoComplete="off" /></label>
        <label className="field"><span>Temporary password</span><input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /><small className="muted">At least 8 characters. Share it with the user securely.</small></label>
        <label className="field"><span>Role</span><select name="role" defaultValue="EMPLOYEE">{HRMS_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select><small className="muted">For an Employee, use the same email as their employee record.</small></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create user"}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Drawer>
  );
}
