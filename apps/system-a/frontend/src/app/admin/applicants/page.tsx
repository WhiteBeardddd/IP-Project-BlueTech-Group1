import { Suspense } from "react";
import ApplicantsView from "./applicants-view";

export default function AdminApplicantsPage() {
  return <Suspense><ApplicantsView /></Suspense>;
}
