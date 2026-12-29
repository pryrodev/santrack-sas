"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import type { BusinessProfileAnswers } from "./types";

export type CompleteOnboardingResult = { ok: true } | { ok: false; error: string };

const BUSINESS_TYPES = ["retail", "wholesale", "ecommerce", "services", "food_hospitality", "other"] as const;
const TEAM_SIZE_RANGES = ["solo", "2_10", "11_50", "51_plus"] as const;

export async function completeBusinessOnboarding(
  answers: BusinessProfileAnswers,
  moduleKeys: string[],
): Promise<CompleteOnboardingResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "Sign in to finish workspace setup." };
  if (org.role !== "owner") return { ok: false, error: "Only the workspace owner can finish setup." };
  if (!org.active) return { ok: false, error: "This workspace is suspended." };
  if (org.businessProfileComplete === true) return { ok: false, error: "Workspace setup is already complete." };
  if (!answers || !BUSINESS_TYPES.includes(answers.businessType) || !TEAM_SIZE_RANGES.includes(answers.teamSizeRange)) {
    return { ok: false, error: "Review the business profile details and try again." };
  }
  if ([answers.tracksInventory, answers.usesSuppliers, answers.managesFinances, answers.wantsLoyalty].some((value) => typeof value !== "boolean")) {
    return { ok: false, error: "Review the business profile details and try again." };
  }
  if (!Array.isArray(moduleKeys) || moduleKeys.some((key) => typeof key !== "string")) {
    return { ok: false, error: "Review the selected modules and try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_business_onboarding", {
    p_organization_id: org.orgId,
    p_business_type: answers.businessType,
    p_tracks_inventory: answers.tracksInventory,
    p_uses_suppliers: answers.usesSuppliers,
    p_manages_finances: answers.managesFinances,
    p_team_size_range: answers.teamSizeRange,
    p_wants_loyalty: answers.wantsLoyalty,
    p_module_keys: [...new Set(moduleKeys)],
  });
  if (error) {
    console.error("Could not complete business onboarding.", { organizationId: org.orgId, error: error.message });
    return { ok: false, error: "We couldn’t save your setup. Please try again." };
  }

  revalidatePath("/onboarding");
  revalidatePath("/dashboard");
  revalidatePath("/workspace");
  return { ok: true };
}
