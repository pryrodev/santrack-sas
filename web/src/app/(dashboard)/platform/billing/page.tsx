import { PlatformBilling } from "@/features/platform/billing/PlatformBilling";
import { getPlatformBillingData, getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Billing â€” SANTRACK" };

export default async function PlatformBillingPage() {
  const context = await getPlatformContext();
  const canRead = hasPlatformPermission(context.roles, "billing.read", context.permissions);
  const canManage = hasPlatformPermission(context.roles, "billing.manage", context.permissions);
  if (!canRead) {
    return (
      <main className="mx-auto w-full max-w-5xl p-md md:p-lg">
        <div className="rounded-xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold">Billing access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Ask a platform super admin to grant billing access.</p>
        </div>
      </main>
    );
  }

  const { plans, subscriptions } = await getPlatformBillingData();
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Billing</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage subscription plans and company subscriptions.</p>
        </div>
      </div>
      <PlatformBilling plans={plans} subscriptions={subscriptions} canManage={canManage} />
    </main>
  );
}
