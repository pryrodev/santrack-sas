import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Frame, FramePanel } from "@/components/reui/frame";

export default function PlatformModulesLoading() {
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg" aria-label="Loading business module marketplace">
      <div className="grid gap-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <section className="grid gap-3" aria-label="Loading module catalog">
        <Skeleton className="h-5 w-32" />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Card key={index} size="sm">
              <CardHeader><Skeleton className="h-5 w-36" /></CardHeader>
              <CardContent className="grid gap-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-8 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <Frame variant="ghost" spacing="sm">
        <FramePanel className="grid gap-3 border-gray-200 bg-white">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </FramePanel>
      </Frame>
    </main>
  );
}
