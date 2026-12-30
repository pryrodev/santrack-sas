import { getActiveOrg } from "@/lib/org";
import { getProfile } from "@/lib/data";
import { getPlatformAdmins, getPlatformContext, getPlatformRoleDefinitions, getPlatformSettings } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import { SettingsTabs } from "./SettingsTabs";
import { getPlatformEmailOverview } from "@/features/platform/email/server";

export const metadata = { title: "System Settings — SANTRACK" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: requestedTab } = await searchParams;
  const [org, platformContext] = await Promise.all([getActiveOrg(), getPlatformContext()]);
  const profile = platformContext.userId
    ? await getProfile(platformContext.userId)
    : { fullName: null, avatarUrl: null };
  const canManage = org?.role === "owner" || org?.role === "admin";
  const canManagePlatformSettings = hasPlatformPermission(platformContext.roles, "settings.manage", platformContext.permissions);
  const canReadPlatformAdmins = hasPlatformPermission(platformContext.roles, "platform_admins.read", platformContext.permissions);
  const [platformSettings, platformAdmins, platformRoleDefinitions] = await Promise.all([
    canManagePlatformSettings ? getPlatformSettings() : Promise.resolve(null),
    canReadPlatformAdmins ? getPlatformAdmins() : Promise.resolve(null),
    canReadPlatformAdmins ? getPlatformRoleDefinitions() : Promise.resolve(null),
  ]);
  const platformEmail = canManagePlatformSettings ? await getPlatformEmailOverview() : null;

  return (
    <div className="relative flex-1 overflow-y-auto bg-white p-md md:p-lg lg:p-xl">
      <div className="mb-lg max-w-container-max mx-auto">
        <h1 className="font-headline-xl text-headline-xl text-on-surface">Settings</h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-xs">
          {platformContext.isPlatformAdmin
            ? "Manage your SANTRACK account and system configuration."
            : "Manage your profile, workspace preferences and organizational data."}
        </p>
      </div>

      <div className="max-w-container-max mx-auto">
        <SettingsTabs
          org={org ? { name: org.orgName, currency: org.currency, taxRate: org.taxRate, role: org.role } : null}
          profile={{ name: profile.fullName ?? "", avatarUrl: profile.avatarUrl }}
          canManage={!!canManage}
          platformSettings={platformSettings}
          platformEmail={platformEmail}
          platformAdmins={platformAdmins}
          platformRoleDefinitions={platformRoleDefinitions}
          canManagePlatformAdmins={hasPlatformPermission(platformContext.roles, "platform_admins.manage", platformContext.permissions)}
          canManageRoleDefinitions={platformContext.isPlatformSuperAdmin}
          initialTab={
            requestedTab === "roles" && canReadPlatformAdmins && platformAdmins
              ? "roles"
              : requestedTab === "email" && canManagePlatformSettings
                ? "email"
              : requestedTab === "system" && canManagePlatformSettings && platformSettings
                ? "system"
                : canManagePlatformSettings
                  ? "system"
                  : "profile"
          }
        />
      </div>
    </div>
  );
}
