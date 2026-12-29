/** Platform capabilities are separate from workspace user roles. */
export const PLATFORM_PERMISSIONS = [
  "overview.read",
  "companies.read",
  "companies.create",
  "companies.status.update",
  "users.read",
  "users.manage",
  "platform_admins.read",
  "platform_admins.manage",
  "billing.read",
  "billing.manage",
  "support.read",
  "support.manage",
  "audit_logs.read",
  "audit_logs.manage",
  "settings.manage",
  "modules.read",
  "modules.manage",
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export const PLATFORM_ROLES = [
  "super_admin",
  "platform_operator",
  "support_agent",
  "billing_admin",
  "auditor",
  "settings_admin",
] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

const ROLE_PERMISSIONS: Record<PlatformRole, readonly PlatformPermission[]> = {
  super_admin: PLATFORM_PERMISSIONS,
  platform_operator: [
    "overview.read",
    "companies.read",
    "companies.create",
    "companies.status.update",
    "users.read",
    "users.manage",
    "modules.read",
    "modules.manage",
  ],
  support_agent: ["overview.read", "companies.read", "users.read", "support.read", "support.manage"],
  billing_admin: ["overview.read", "companies.read", "billing.read", "billing.manage"],
  auditor: ["overview.read", "companies.read", "users.read", "platform_admins.read", "audit_logs.read"],
  settings_admin: ["overview.read", "settings.manage"],
};

export function platformPermissions(roles: readonly PlatformRole[]): ReadonlySet<PlatformPermission> {
  return new Set(roles.flatMap((role) => ROLE_PERMISSIONS[role]));
}

export function hasPlatformPermission(
  roles: readonly PlatformRole[],
  permission: PlatformPermission,
): boolean {
  return platformPermissions(roles).has(permission);
}
