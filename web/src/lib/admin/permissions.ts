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

/** Role keys are database-backed and can be created by a Super Admin. */
export type PlatformRole = string;

export function platformPermissions(
  _roles: readonly PlatformRole[],
  resolvedPermissions: readonly PlatformPermission[],
): ReadonlySet<PlatformPermission> {
  return new Set(resolvedPermissions);
}

export function hasPlatformPermission(
  roles: readonly PlatformRole[],
  permission: PlatformPermission,
  resolvedPermissions: readonly PlatformPermission[],
): boolean {
  return platformPermissions(roles, resolvedPermissions).has(permission);
}
