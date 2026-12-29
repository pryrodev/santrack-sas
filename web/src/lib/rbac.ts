import { redirect } from "next/navigation";
import { getActiveOrg, type ActiveOrg } from "@/lib/org";
import type { UserRole } from "@/lib/supabase/database.types";

/**
 * Roles allowed to take/settle a payment into an account. Staff place due
 * orders only; a cashier or accountant (or an owner/admin/manager) settles them.
 */
export const PAYMENT_SETTLER_ROLES: UserRole[] = [
  "owner",
  "admin",
  "manager",
  "accountant",
  "cashier",
];

/** Roles allowed to manage shared catalog, inventory, and purchasing data. */
export const OPERATIONS_MANAGER_ROLES: UserRole[] = ["owner", "admin", "manager"];

/** Roles allowed to manage finance records and reports. */
export const FINANCE_MANAGER_ROLES: UserRole[] = ["owner", "admin", "accountant"];

/** Keep mutation authorization independent from route and sidebar visibility. */
export function hasWorkspaceRole(role: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(role);
}

export function canSettlePayments(role: UserRole): boolean {
  return PAYMENT_SETTLER_ROLES.includes(role);
}

/**
 * Server-side page guard: redirects to /login if unauthenticated, or to
 * /dashboard if the user's role isn't in `allowed`. Returns the org otherwise.
 * Defense-in-depth alongside the role-filtered sidebar.
 */
export async function requireRole(allowed: UserRole[]): Promise<ActiveOrg> {
  const org = await getActiveOrg();
  if (!org) redirect("/login");
  if (!allowed.includes(org.role)) redirect("/dashboard");
  return org;
}
