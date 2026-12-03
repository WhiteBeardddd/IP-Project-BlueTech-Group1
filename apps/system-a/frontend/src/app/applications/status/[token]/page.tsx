import type { Metadata } from "next";
import StatusView from "./status-view";

export const metadata: Metadata = {
  title: "Application status | BlueTech Careers",
  // Private link: keep it out of search engines.
  robots: { index: false, follow: false },
};

export default async function ApplicationStatusPage(props: PageProps<"/applications/status/[token]">) {
  const { token } = await props.params;
  return <StatusView token={token} />;
}
