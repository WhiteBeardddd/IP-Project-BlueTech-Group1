import { Suspense } from "react";
import { RequireAuth } from "@/lib/auth";
import EmployeesView from "./employees-view";

export default function EmployeesPage() {
  return (
    <RequireAuth permission="viewHrRecords">
      <Suspense>
        <EmployeesView />
      </Suspense>
    </RequireAuth>
  );
}
