import type { Metadata } from "next";
import { Suspense } from "react";
import ApplicationView from "./application-view";

export const metadata: Metadata = { title: "Your application" };

export default async function ApplicationPage(props: PageProps<"/applications/[id]">) {
  const { id } = await props.params;
  return <Suspense><ApplicationView id={id} /></Suspense>;
}
