import type { Metadata } from "next";
import { RequireRole } from "@/lib/auth";
import AdminNav from "./admin-nav";

export const metadata: Metadata = {
  title: "Portal admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <RequireRole roles={["PORTAL_ADMIN"]}>
      <main className="page container">
        <AdminNav />
        {children}
      </main>
    </RequireRole>
  );
}
