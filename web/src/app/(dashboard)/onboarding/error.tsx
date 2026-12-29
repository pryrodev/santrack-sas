"use client";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/ui/button";

export default function WorkspaceOnboardingError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl p-md md:p-lg">
      <Alert variant="destructive">
        <AlertTitle>Workspace setup could not load</AlertTitle>
        <AlertDescription>We couldn’t load the available business modules.</AlertDescription>
        <AlertAction><Button variant="outline" size="sm" onClick={reset}>Retry</Button></AlertAction>
      </Alert>
    </main>
  );
}
