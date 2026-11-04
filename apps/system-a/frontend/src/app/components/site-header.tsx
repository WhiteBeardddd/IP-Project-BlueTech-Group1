"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { homeFor, useAuth } from "@/lib/auth";
import { BriefcaseIcon } from "./icons";

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { account, logout } = useAuth();

  const links = [
    { href: "/", label: "Home" },
    { href: "/jobs", label: "Jobs" },
    { href: "/about", label: "About" },
  ];
  if (account) links.push({ href: homeFor(account.role), label: account.role === "JOB_BOARD_ADMIN" ? "Admin" : "My jobs" });

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" href="/" aria-label="BlueTech Job Board home">
          <span className="brand-mark"><BriefcaseIcon /></span>
          <span className="brand-copy"><strong>BlueTech</strong><span>JOB BOARD</span></span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          {links.map(({ href, label }) => (
            <Link key={href} className={`nav-link${isActive(href) ? " active" : ""}`} href={href} aria-current={isActive(href) ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {account ? (
          <div className="header-account">
            <span className="header-note"><span className="status-dot" /> {account.full_name}</span>
            <button type="button" className="link-button" onClick={() => { logout(); router.push("/"); }}>Sign out</button>
          </div>
        ) : (
          <Link className="header-note" href="/login"><span className="status-dot" /> For recruiters</Link>
        )}
      </div>
    </header>
  );
}
