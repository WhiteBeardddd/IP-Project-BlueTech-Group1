import { Suspense } from "react";
import { RequireAuth } from "@/lib/auth";
import ApplicantsView from "./applicants-view";

export default function ApplicantsPage() {
  return (
    <RequireAuth permission="manageApplicants">
      <Suspense>
        <ApplicantsView />
      </Suspense>
    </RequireAuth>
  );
}
