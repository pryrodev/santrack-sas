import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPlatformAuditLogs, getPlatformContext, getPlatformRuntimeSettings } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { INVENTORY_FEATURES } from "@/features/platform/modules/inventoryFeatures";
import { getAuditLogs, getProfile } from "@/lib/data";
import { signOut } from "@/lib/auth/actions";
import { PATHNAME_HEADER } from "@/lib/supabase/constants";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [platformContext, org, runtimeSettings] = await Promise.all([
    getPlatformContext(),
    getActiveOrg(),
    getPlatformRuntimeSettings(),
  ]);
  const { isPlatformAdmin, isPlatformSuperAdmin, roles: platformRoles, permissions: platformPermissions } = platformContext;
  const profile = org ? await getProfile(org.userId) : { fullName: null, avatarUrl: null };
  const canReadWorkspaceActivity = org && (org.role === "owner" || org.role === "admin");
  const canReadPlatformActivity = hasPlatformPermission(platformRoles, "audit_logs.read", platformPermissions);
  const [workspaceActivity, platformActivity] = await Promise.all([
    canReadWorkspaceActivity ? getAuditLogs(org.orgId, 5) : Promise.resolve([]),
    canReadPlatformActivity ? getPlatformAuditLogs(5) : Promise.resolve([]),
  ]);
  const notifications = canReadPlatformActivity
    ? platformActivity.map((event) => ({
      id: event.id,
      title: event.action,
      detail: `${event.company} · ${event.user}`,
      timeLabel: new Date(event.createdAt).toLocaleString(),
      severity: event.severity,
      href: getPlatformActivityHref(event, platformRoles, platformPermissions),
    }))
    : workspaceActivity.map((event) => ({
      id: `workspace-${event.id}`,
      title: event.action,
      detail: event.userName,
      timeLabel: `${event.date} · ${event.time}`,
      severity: event.severity,
      href: "/logs",
    }));
  const activityHref = canReadPlatformActivity ? "/platform/audit" : "/logs";

  // A suspended company locks out its members — platform admins are exempt so
  // they can still reach the Platform Console to reactivate it.
  if (org && !org.active && !isPlatformSuperAdmin) {
    return <SuspendedScreen name={org.orgName} />;
  }
  if (runtimeSettings.maintenanceMode && !isPlatformAdmin) {
    return <MaintenanceScreen supportEmail={runtimeSettings.supportEmail} platformName={runtimeSettings.platformName} />;
  }
  const currentPath = (await headers()).get(PATHNAME_HEADER);
  const isPlatformArea = currentPath === "/settings" || currentPath?.startsWith("/platform/") || currentPath === "/platform";
  if (org?.role === "owner" && org.businessProfileComplete === false && currentPath !== "/onboarding" && !isPlatformArea) {
    redirect("/onboarding");
  }
  if (org?.role === "owner" && org.businessProfileComplete === true && currentPath === "/onboarding") {
    redirect("/dashboard");
  }

  return (
    <AppShell
      isPlatformAdmin={isPlatformAdmin}
      platformRoles={platformRoles}
      platformPermissions={platformPermissions}
      platformName={runtimeSettings.platformName}
      workspaceName={org?.orgName ?? "Workspace"}
      enabledModules={org?.enabledModules ?? null}
      enabledFeatures={org
        ? INVENTORY_FEATURES.filter((feature) => hasWorkspaceFeature(org, "inventory_management", feature.key)).map((feature) => feature.key)
        : []}
      userName={profile.fullName ?? org?.orgName ?? "You"}
      avatarUrl={profile.avatarUrl}
      role={org?.role}
      notifications={notifications.slice(0, 5)}
      activityHref={canReadPlatformActivity || canReadWorkspaceActivity ? activityHref : undefined}
    >
      {children}
    </AppShell>
  );
}

function getPlatformActivityHref(
  event: { action: string; targetType: string; targetId: string | null; organizationId: string },
  roles: Parameters<typeof hasPlatformPermission>[0],
  permissions: Parameters<typeof hasPlatformPermission>[2],
) {
  const auditHref = "/platform/audit";
  if (event.action === "billing.subscription.updated" || event.targetType === "billing_plan") {
    return hasPlatformPermission(roles, "billing.read", permissions) ? "/platform/billing" : auditHref;
  }
  if (event.targetType === "support_ticket") {
    return hasPlatformPermission(roles, "support.read", permissions) && event.targetId
      ? `/platform/support/${encodeURIComponent(event.targetId)}`
      : auditHref;
  }
  if (event.targetType === "settings") {
    return hasPlatformPermission(roles, "settings.manage", permissions) ? "/settings?tab=system" : auditHref;
  }
  if (event.targetType === "platform_user") {
    return hasPlatformPermission(roles, "platform_admins.read", permissions) ? "/settings?tab=roles" : auditHref;
  }
  if (event.targetType === "company" && event.organizationId) {
    if (event.action === "company.modules.updated" && hasPlatformPermission(roles, "modules.read", permissions)) {
      return `/platform/companies?companyId=${encodeURIComponent(event.organizationId)}`;
    }
    return hasPlatformPermission(roles, "companies.read", permissions)
      ? `/platform/companies?companyId=${encodeURIComponent(event.organizationId)}`
      : auditHref;
  }
  return auditHref;
}

function MaintenanceScreen({ supportEmail, platformName }: { supportEmail: string; platformName: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-lg rounded-xl border bg-card p-8 text-center shadow-sm">
        <Icon name="engineering" size={32} className="mx-auto mb-4 text-primary" />
        <h1 className="text-2xl font-semibold">{platformName} is under maintenance</h1>
        <p className="mt-3 text-muted-foreground">Workspace access will return when maintenance is complete.</p>
        {supportEmail ? <a className="mt-5 inline-block text-primary underline" href={`mailto:${supportEmail}`}>Contact support</a> : null}
      </div>
    </main>
  );
}

function SuspendedScreen({ name }: { name: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-md">
      <div className="max-w-md w-full text-center bg-surface border border-outline-variant rounded-xl p-xl shadow-xs">
        <div className="w-16 h-16 rounded-full bg-error-container/30 text-error flex items-center justify-center mx-auto mb-lg">
          <Icon name="block" size={32} />
        </div>
        <h1 className="font-headline-xl text-headline-xl text-on-surface mb-sm">Workspace suspended</h1>
        <p className="font-body-md text-body-md text-on-surface-variant">
          Access to <span className="font-semibold text-on-surface">{name}</span> has been paused by the
          platform administrator. Please contact your administrator to restore access.
        </p>
        <form action={signOut} className="mt-lg">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-lg py-sm rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors font-label-md text-label-md"
          >
            <Icon name="logout" size={18} /> Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
