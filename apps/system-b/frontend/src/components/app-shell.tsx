"use client";

import type { HrmsPermission } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";

const NAV: { href: string; label: string; icon: string; permission: HrmsPermission }[] = [
  { href: "/", label: "Dashboard", icon: "◧", permission: "viewHrRecords" },
  { href: "/employees", label: "Employees", icon: "◉", permission: "viewHrRecords" },
  { href: "/candidates", label: "Candidates", icon: "✦", permission: "viewCandidates" },
  { href: "/attendance", label: "Attendance", icon: "◷", permission: "viewHrRecords" },
  { href: "/payroll", label: "Payroll", icon: "₱", permission: "viewHrRecords" },
  { href: "/users", label: "Users & roles", icon: "⚿", permission: "manageUsers" },
  { href: "/me", label: "My profile", icon: "☺", permission: "selfService" },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { session, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className={`shell${menuOpen ? " menu-open" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">B</span>
          <span><strong>BlueTech</strong><small>HRMS</small></span>
        </div>
        <nav aria-label="Main">
          {NAV.filter((item) => can(item.permission)).map((item) => (
            <Link key={item.href} href={item.href} className={`nav-item${isActive(item.href) ? " active" : ""}`} aria-current={isActive(item.href) ? "page" : undefined} onClick={() => setMenuOpen(false)}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}
            </Link>
          ))}
        </nav>
        {session && (
          <div className="sidebar-user">
            <div className="avatar" aria-hidden="true">{(session.employee?.full_name ?? session.user.email).charAt(0).toUpperCase()}</div>
            <div className="who">
              <strong>{session.employee?.full_name ?? session.user.email}</strong>
              <small>{ROLE_LABELS[session.role]}</small>
            </div>
            <button type="button" className="link" onClick={() => { logout(); router.replace("/login"); }}>Sign out</button>
          </div>
        )}
      </aside>
      <div className="main">
        <div className="mobile-bar">
          <button type="button" className="icon-btn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
          <strong>BlueTech HRMS</strong>
        </div>
        <main className="content">{children}</main>
      </div>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
    </div>
  );
}
