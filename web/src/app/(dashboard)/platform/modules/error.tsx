"use client";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/ui/button";

export default function PlatformModulesError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <Alert variant="destructive">
        <AlertTitle>Module marketplace could not load</AlertTitle>
        <AlertDescription>We couldn’t load the module catalog and workspace assignments.</AlertDescription>
        <AlertAction><Button variant="outline" size="sm" onClick={reset}>Retry</Button></AlertAction>
      </Alert>
    </main>
  );
}
