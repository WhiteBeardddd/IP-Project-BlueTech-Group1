"use client";

import { BellSimple, CaretDown, SignOut, UserCircle } from "@phosphor-icons/react";
import type { ApplicantNotification } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { initials, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Logo } from "./logo";

export default function SiteHeader() {
  const pathname = usePathname();
  const { account, ready } = useAuth();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const links = [
    { href: "/jobs", label: "Jobs" },
    { href: "/about", label: "About" },
  ];
  if (account?.role === "APPLICANT") links.push({ href: "/applications", label: "My applications" });
  if (account?.role === "PORTAL_ADMIN") links.push({ href: "/admin", label: "Portal admin" });

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />
        <nav className="main-nav" aria-label="Main">
          {links.map(({ href, label }) => (
            <Link key={href} className={`nav-link${isActive(href) ? " active" : ""}`} href={href} aria-current={isActive(href) ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="header-actions">
          {!ready ? null : account ? (
            <>
              {account.role === "APPLICANT" && <Notifications />}
              <AccountMenu />
            </>
          ) : (
            <>
              <Link className="btn btn-ghost" href={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link>
              <Link className="btn btn-primary" href="/register">Create account</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** Closes a popover on outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function AccountMenu() {
  const { account, logout } = useAuth();
  const router = useRouter();
  const { open, setOpen, ref } = usePopover();
  if (!account) return null;

  return (
    <div className="popover-wrap" ref={ref}>
      <button type="button" className="account-trigger" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials(account.full_name)}</span>
        <span className="account-name">{account.full_name.split(" ")[0]}</span>
        <CaretDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="popover menu" role="menu">
          <div className="menu-head">
            <strong>{account.full_name}</strong>
            <span>{account.email}</span>
          </div>
          <Link role="menuitem" className="menu-item" href="/profile" onClick={() => setOpen(false)}><UserCircle size={18} aria-hidden="true" /> Profile</Link>
          <button role="menuitem" type="button" className="menu-item" onClick={() => { logout(); router.push("/"); }}><SignOut size={18} aria-hidden="true" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { request } = useAuth();
  const pathname = usePathname();
  const { open, setOpen, ref } = usePopover();
  const { data, setData, reload } = useResource(
    () => request<{ unread: number; items: ApplicantNotification[] }>(JOB_BOARD_ROUTES.me.notifications),
    [pathname],
    5_000,
  );

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && data?.unread) {
      request(JOB_BOARD_ROUTES.me.readNotifications, { body: {} }).then(() => {
        setData({ ...data, unread: 0 });
        reload();
      }).catch(() => {});
    }
  }

  const unread = data?.unread ?? 0;
  return (
    <div className="popover-wrap" ref={ref}>
      <button type="button" className="icon-btn" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} onClick={toggle}>
        <BellSimple size={20} aria-hidden="true" />
        {unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="popover notif" role="dialog" aria-label="Notifications">
          <div className="notif-head"><strong>Updates</strong></div>
          {!data?.items.length ? (
            <p className="notif-empty">Nothing yet. When the hiring team moves your application, you’ll see it here and by email.</p>
          ) : (
            <ul className="notif-list">
              {data.items.slice(0, 8).map((n) => (
                <li key={n.id} className={n.read_at ? "" : "unread"}>
                  <Link href={n.application_id ? `/applications/${n.application_id}` : "/applications"} onClick={() => setOpen(false)}>
                    <strong>{n.title}</strong>
                    <span>{n.body}</span>
                    <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
