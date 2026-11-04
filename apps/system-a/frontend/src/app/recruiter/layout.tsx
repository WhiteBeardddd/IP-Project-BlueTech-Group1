import type { Metadata } from "next";
import { RequireRole } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Recruiter | BlueTech Careers",
  robots: { index: false, follow: false },
};

export default function RecruiterLayout({ children }: LayoutProps<"/recruiter">) {
  return <RequireRole roles={["RECRUITER"]}>{children}</RequireRole>;
}
