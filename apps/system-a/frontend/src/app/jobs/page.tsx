import type { Metadata } from "next";
import { Suspense } from "react";
import JobBoard from "../components/job-board";

export const metadata: Metadata = {
  title: "Open Positions | BlueTech Careers",
  description: "Search open BlueTech jobs by role, location, and department.",
};

export default function JobsPage() {
  // JobBoard reads the URL with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={<main className="main-content jobs-page"><p className="muted-note">Loading positions…</p></main>}>
      <JobBoard />
    </Suspense>
  );
}
