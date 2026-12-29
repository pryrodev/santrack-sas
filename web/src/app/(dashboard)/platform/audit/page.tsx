import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import { PlatformAudit } from "@/features/platform/audit/PlatformAudit";
import { getPlatformAuditLogs, getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Platform Audit — SANTRACK" };

export default async function PlatformAuditPage() {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "audit_logs.read")) {
    return (
      <main className="mx-auto w-full max-w-5xl p-6 md:p-8">
        <div className="rounded-xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold">Platform audit access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Ask a platform super admin to grant the audit role.</p>
          <Button nativeButton={false} render={<Link href="/platform" />} variant="outline" className="mt-5">
            <Icon name="arrow_back" size={16} /> Back to Platform Console
          </Button>
        </div>
      </main>
    );
  }

  const events = await getPlatformAuditLogs();
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Platform audit</h1>
          <p className="mt-1 text-sm text-muted-foreground">Review recent security and data activity across company workspaces.</p>
        </div>
        <Button nativeButton={false} render={<Link href="/platform" />} variant="outline">
          <Icon name="arrow_back" size={16} /> Platform Console
        </Button>
      </div>
      <PlatformAudit events={events} />
    </main>
  );
}
