import { redirect } from "next/navigation";
import { getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission, type PlatformPermission } from "@/lib/admin/permissions";

export { hasPlatformPermission, platformPermissions, PLATFORM_PERMISSIONS } from "@/lib/admin/permissions";
export type { PlatformPermission, PlatformRole } from "@/lib/admin/permissions";

/** Page guard. Server actions should check hasPlatformPermission directly and return an error. */
export async function requirePlatformPermission(permission: PlatformPermission): Promise<void> {
  const { roles, permissions } = await getPlatformContext();
  if (!hasPlatformPermission(roles, permission, permissions)) redirect("/dashboard");
}
