"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/applicants", label: "Applicants" },
  { href: "/admin/content", label: "Homepage" },
  { href: "/admin/integration", label: "Integration" },
];

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="subnav" aria-label="Portal admin">
      {TABS.map((t) => {
        const active = t.href === "/admin" ? pathname === "/admin" : pathname.startsWith(t.href);
        return <Link key={t.href} href={t.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>{t.label}</Link>;
      })}
    </nav>
  );
}
