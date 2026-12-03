"use client";

import type { JobPosting } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import JobForm from "../../../components/job-form";
import { PageHeader } from "../../../components/portal";

export default function NewJobPage() {
  const { request } = useAuth();
  const router = useRouter();

  return (
    <main className="main-content portal-page">
      <Link className="back-link" href="/recruiter">← My job postings</Link>
      <PageHeader kicker="NEW POSTING" title="Post a job" />
      <p className="muted-note">This saves a draft. Submit it for approval when it’s ready, and it goes live once an admin approves it.</p>
      <JobForm
        submitLabel="Save draft"
        onCancel={() => router.push("/recruiter")}
        onSubmit={async (body) => {
          const job = await request<JobPosting>(JOB_BOARD_ROUTES.recruiter.jobs, { body });
          router.push(`/recruiter/jobs/${job.id}`);
        }}
      />
    </main>
  );
}
