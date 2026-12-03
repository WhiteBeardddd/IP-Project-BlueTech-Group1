import type { Metadata } from "next";
import { RequireRole } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin | BlueTech Careers",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <RequireRole roles={["JOB_BOARD_ADMIN"]}>{children}</RequireRole>;
}
