import { PlatformModules } from "@/features/platform/modules/PlatformModules";
import { getPlatformContext, getPlatformModuleData } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Business Module Marketplace â€” SANTRACK" };

export default async function PlatformModulesPage() {
  const context = await getPlatformContext();
  const canRead = hasPlatformPermission(context.roles, "modules.read", context.permissions);
  if (!canRead) {
    return (
      <main className="mx-auto w-full max-w-5xl p-md md:p-lg">
        <div className="rounded-xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold">Module administration access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Ask a platform super admin to grant module access.</p>
        </div>
      </main>
    );
  }
  const { modules, companies, featureEntitlementsAvailable } = await getPlatformModuleData();
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg">
      <div>
        <h1 className="font-headline-xl text-headline-xl text-on-surface">Business module marketplace</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage the business modules SANTRACK offers to workspaces.</p>
      </div>
      <PlatformModules modules={modules} companies={companies} canManage={hasPlatformPermission(context.roles, "modules.manage", context.permissions)} featureEntitlementsAvailable={featureEntitlementsAvailable}/>
    </main>
  );
}
