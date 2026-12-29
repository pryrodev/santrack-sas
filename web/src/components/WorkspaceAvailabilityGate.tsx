import { getPlatformContext, getPlatformRuntimeSettings } from "@/lib/admin/data";
import { getActiveOrg } from "@/lib/org";
import { Icon } from "@/components/Icon";

export async function WorkspaceAvailabilityGate({ children }: { children: React.ReactNode }) {
  const [context, org, settings] = await Promise.all([
    getPlatformContext(),
    getActiveOrg(),
    getPlatformRuntimeSettings(),
  ]);
  if (org && !org.active && !context.isPlatformSuperAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-xl border bg-card p-8 text-center shadow-sm">
          <Icon name="block" size={32} className="mx-auto mb-4 text-destructive" />
          <h1 className="text-2xl font-semibold">Workspace suspended</h1>
          <p className="mt-3 text-muted-foreground">Access to {org.orgName} is paused by the platform team.</p>
        </div>
      </main>
    );
  }
  if (settings.maintenanceMode && !context.isPlatformAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-lg rounded-xl border bg-card p-8 text-center shadow-sm">
          <Icon name="engineering" size={32} className="mx-auto mb-4 text-primary" />
          <h1 className="text-2xl font-semibold">{settings.platformName} is under maintenance</h1>
          <p className="mt-3 text-muted-foreground">Workspace access will return when maintenance is complete.</p>
          {settings.supportEmail ? <a className="mt-5 inline-block text-primary underline" href={`mailto:${settings.supportEmail}`}>Contact support</a> : null}
        </div>
      </main>
    );
  }
  return children;
}
