import { Suspense } from "react";
import { RequireAuth } from "@/lib/auth";
import OnboardingView from "./onboarding-view";

export default function OnboardingPage() {
  return (
    <RequireAuth permission="manageOnboarding">
      <Suspense>
        <OnboardingView />
      </Suspense>
    </RequireAuth>
  );
}
