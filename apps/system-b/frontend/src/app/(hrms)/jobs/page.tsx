import { Suspense } from "react";
import { RequireAuth } from "@/lib/auth";
import JobsView from "./jobs-view";

export default function JobsPage() {
  return (
    <RequireAuth permission="manageJobs">
      <Suspense>
        <JobsView />
      </Suspense>
    </RequireAuth>
  );
}
