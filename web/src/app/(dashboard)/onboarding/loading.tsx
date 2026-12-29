import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function WorkspaceOnboardingLoading() {
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-52px)] w-full max-w-3xl items-start justify-center p-md md:p-lg">
      <Card size="sm" className="w-full">
        <CardHeader className="grid gap-4">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </CardHeader>
        <CardContent className="grid gap-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
        <CardFooter className="justify-end"><Skeleton className="h-8 w-24" /></CardFooter>
      </Card>
    </main>
  );
}
