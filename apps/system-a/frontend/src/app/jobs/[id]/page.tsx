import type { Metadata } from "next";
import JobDetailView from "./job-detail";

export const metadata: Metadata = { title: "Job details" };

export default async function JobDetailPage(props: PageProps<"/jobs/[id]">) {
  const { id } = await props.params;
  return <JobDetailView id={id} />;
}
