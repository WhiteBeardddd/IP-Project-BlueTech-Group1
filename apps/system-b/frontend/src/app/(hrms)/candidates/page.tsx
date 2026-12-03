import { Suspense } from "react";
import { RequireAuth } from "@/lib/auth";
import CandidatesView from "./candidates-view";

export default function CandidatesPage() {
  return (
    <RequireAuth permission="viewCandidates">
      <Suspense>
        <CandidatesView />
      </Suspense>
    </RequireAuth>
  );
}
