import AppShell from "@/components/app-shell";
import { RequireAuth } from "@/lib/auth";

/** Every signed-in page: auth check plus the sidebar shell. */
export default function HrmsLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
