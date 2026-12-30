import { CreateSupportTicketDialog, PlatformSupportQueue } from "@/features/platform/support/PlatformSupport";
import {
  getPlatformContext,
  getPlatformSupportCompanies,
  getPlatformSupportQueue,
} from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Support â€” SANTRACK" };

export default async function PlatformSupportPage() {
  const context = await getPlatformContext();
  const canRead = hasPlatformPermission(context.roles, "support.read", context.permissions);
  const canManage = hasPlatformPermission(context.roles, "support.manage", context.permissions);
  if (!canRead) {
    return (
      <main className="mx-auto w-full max-w-5xl p-md md:p-lg">
        <div className="rounded-xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold">Support access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Ask a super admin to grant support access.</p>
        </div>
      </main>
    );
  }
  const [tickets, companies] = await Promise.all([
    getPlatformSupportQueue(),
    canManage ? getPlatformSupportCompanies() : Promise.resolve([]),
  ]);
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Support</h1>
          <p className="mt-1 text-sm text-muted-foreground">Record and track internal support cases for company workspaces.</p>
        </div>
        {canManage ? <CreateSupportTicketDialog companies={companies} /> : null}
      </div>
      <PlatformSupportQueue tickets={tickets} />
    </main>
  );
}
