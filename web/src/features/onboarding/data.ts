import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/org";
import type { OnboardingModule } from "./types";

export async function getOnboardingModules(): Promise<OnboardingModule[]> {
  const org = await getActiveOrg();
  if (!org || org.role !== "owner" || org.businessProfileComplete !== false) return [];

  const admin = createAdminClient();
  if (!admin) throw new Error("Workspace setup is temporarily unavailable.");
  const { data, error } = await admin
    .from("platform_modules")
    .select("module_key, name, description, category")
    .eq("available", true)
    .order("sort_order");
  if (error) throw new Error("Could not load the available business modules.", { cause: error });

  return (data ?? []).map((module) => ({
    key: module.module_key,
    name: module.name,
    description: module.description,
    category: module.category,
  }));
}
