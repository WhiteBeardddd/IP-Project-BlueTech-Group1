import type { Metadata } from "next";
import { Suspense } from "react";
import { JobListSkeleton } from "../components/ui";
import JobsView from "./jobs-view";

export const metadata: Metadata = {
  title: "Open roles",
  description: "Search open BlueTech roles by title, team, work setup and type.",
};

export default function JobsPage() {
  // JobsView reads filters from the URL (useSearchParams), which needs a Suspense boundary.
  return (
    <Suspense fallback={<main className="page container"><JobListSkeleton /></main>}>
      <JobsView />
    </Suspense>
  );
}
