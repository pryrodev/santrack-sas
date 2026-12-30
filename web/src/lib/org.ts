import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { USER_ID_HEADER } from "@/lib/supabase/constants";
import type { UserRole } from "@/lib/supabase/database.types";
import { defaultInventoryFeatureEnabled } from "@/features/platform/modules/inventoryFeatures";

export type ActiveOrg = {
  userId: string;
  orgId: string;
  orgName: string;
  currency: string;
  taxRate: number;
  role: UserRole;
  active: boolean;
  enabledModules: string[] | null;
  moduleFeatureAssignments: { moduleKey: string; featureKey: string; enabled: boolean }[] | null;
  businessProfileComplete: boolean | null;
};

/** Server-side entitlement check for mutations that may bypass route middleware. */
export function hasWorkspaceModule(org: ActiveOrg, moduleKey: string): boolean {
  return org.enabledModules?.includes(moduleKey) ?? false;
}

/** Only features explicitly marked as default-enabled inherit access without an override. */
export function hasWorkspaceFeature(org: ActiveOrg, moduleKey: string, featureKey: string): boolean {
  if (!hasWorkspaceModule(org, moduleKey) || !org.moduleFeatureAssignments) return false;
  const assignment = org.moduleFeatureAssignments.find(
    (item) => item.moduleKey === moduleKey && item.featureKey === featureKey,
  );
  return assignment?.enabled ?? (moduleKey === "inventory_management" && defaultInventoryFeatureEnabled(featureKey));
}

/**
 * Resolves the signed-in user's active organization (their first membership).
 * Returns null when unauthenticated or not yet a member of any org.
 *
 * The user id comes from the `x-user-id` request header, which the middleware
 * sets after validating the session with auth.getUser() — so we skip a second
 * network round-trip here. The membership query still carries the auth JWT, so
 * RLS enforces tenant scoping regardless of the header value.
 * Wrapped in cache() to dedupe across a single request's render + actions.
 */
export const getActiveOrg = cache(
  async (): Promise<ActiveOrg | null> => {
    const userId = (await headers()).get(USER_ID_HEADER);
    if (!userId) return null;

    const supabase = await createClient();

    // Single joined query: pull the membership and its organization together
    // instead of two sequential round-trips.
    const { data: membership } = await supabase
      .from("organization_members")
      .select("organization_id, role, organizations(name, currency, tax_rate, is_active)")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!membership) return null;

    const org = membership.organizations;
    const [moduleResult, featureResult, businessProfileResult] = await Promise.all([
      supabase
        .from("organization_modules")
        .select("module_key")
        .eq("organization_id", membership.organization_id)
        .eq("enabled", true),
      supabase
        .from("organization_module_features")
        .select("module_key, feature_key, enabled")
        .eq("organization_id", membership.organization_id),
      membership.role === "owner"
        ? supabase
            .from("organization_business_profiles")
            .select("organization_id")
            .eq("organization_id", membership.organization_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    return {
      userId,
      orgId: membership.organization_id,
      orgName: org?.name ?? "Workspace",
      currency: org?.currency ?? "USD",
      taxRate: org?.tax_rate ?? 0,
      role: membership.role,
      active: org?.is_active ?? true,
      enabledModules: moduleResult.error ? null : (moduleResult.data ?? []).map((module) => module.module_key),
      moduleFeatureAssignments: featureResult.error
        ? featureResult.error.code === "42P01" || featureResult.error.code === "PGRST205"
          ? []
          : null
        : (featureResult.data ?? []).map((feature) => ({
            moduleKey: feature.module_key,
            featureKey: feature.feature_key,
            enabled: feature.enabled,
          })),
      businessProfileComplete: membership.role === "owner"
        ? businessProfileResult.error ? null : Boolean(businessProfileResult.data)
        : null,
    };
  },
);
