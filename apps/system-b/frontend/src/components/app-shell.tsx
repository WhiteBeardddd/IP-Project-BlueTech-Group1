"use client";

import type { HrmsPermission } from "@bluetech/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PASSWORD_PATH, useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission: HrmsPermission;
}

const NAV: { heading: string | null; items: NavItem[] }[] = [
  { heading: null, items: [{ href: "/", label: "Dashboard", icon: "◧", permission: "viewDashboard" }] },
  {
    heading: "Recruitment",
    items: [
      { href: "/applicants", label: "Applicants", icon: "✦", permission: "manageApplicants" },
      { href: "/jobs", label: "Job postings", icon: "▤", permission: "manageJobs" },
    ],
  },
  {
    heading: "People",
    items: [
      { href: "/employees", label: "Employees", icon: "◉", permission: "viewHrRecords" },
      { href: "/onboarding", label: "Onboarding", icon: "☑", permission: "manageOnboarding" },
      { href: "/attendance", label: "Attendance", icon: "◷", permission: "viewHrRecords" },
    ],
  },
  {
    heading: "Pay",
    items: [
      { href: "/salaries", label: "Salaries", icon: "≡", permission: "viewHrRecords" },
      { href: "/payroll", label: "Payroll", icon: "₱", permission: "viewHrRecords" },
    ],
  },
  {
    heading: "Admin",
    items: [
      { href: "/users", label: "Users & roles", icon: "⚿", permission: "manageUsers" },
      { href: "/settings", label: "Settings", icon: "⚙", permission: "manageSettings" },
    ],
  },
  { heading: "You", items: [{ href: "/me", label: "My profile", icon: "☺", permission: "selfService" }] },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { session, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const name = session?.user.full_name ?? session?.employee?.full_name ?? session?.user.email ?? "";

  return (
    <div className={`shell${menuOpen ? " menu-open" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">B</span>
          <span><strong>BlueTech</strong><small>HRMS</small></span>
        </div>
        <nav aria-label="Main" className="nav">
          {NAV.map((group) => {
            const items = group.items.filter((item) => can(item.permission));
            if (!items.length) return null;
            return (
              <div key={group.heading ?? "top"} className="nav-group">
                {group.heading && <span className="nav-heading">{group.heading}</span>}
                {items.map((item) => (
                  <Link key={item.href} href={item.href} className={`nav-item${isActive(item.href) ? " active" : ""}`} aria-current={isActive(item.href) ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                    <span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        {session && (
          <div className="sidebar-user">
            <div className="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</div>
            <div className="who">
              <strong>{name}</strong>
              <small>{ROLE_LABELS[session.role]}</small>
            </div>
            <div className="sidebar-links">
              <Link className="link" href={PASSWORD_PATH}>Password</Link>
              <button type="button" className="link" onClick={() => { logout(); router.replace("/login"); }}>Sign out</button>
            </div>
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
