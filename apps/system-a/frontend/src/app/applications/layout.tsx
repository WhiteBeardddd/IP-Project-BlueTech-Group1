import { RequireRole } from "@/lib/auth";

export default function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole roles={["APPLICANT"]}>{children}</RequireRole>;
}
