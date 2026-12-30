"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

export async function createProductUnitConversion(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage unit conversions." };
  if (!hasWorkspaceFeature(org, "inventory_management", "unit_conversions")) return { ok: false, error: "Unit conversions are not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();
  const factor = Number.parseInt(String(formData.get("base_units_per_pack") ?? ""), 10);
  if (!productId || !name || !code) return { ok: false, error: "Choose a product and enter the pack name and code." };
  if (!Number.isInteger(factor) || factor < 2) return { ok: false, error: "A pack must contain at least two base units." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_product_unit_conversion", {
    p_organization_id: org.orgId,
    p_product_id: productId,
    p_name: name,
    p_code: code,
    p_base_units_per_pack: factor,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/unit-conversions");
  revalidatePath("/purchases/receiving");
  return { ok: true, message: "Unit conversion created." };
}

export async function setProductUnitConversionActive(formData: FormData): Promise<void> {
  const org = await getActiveOrg();
  if (!org || !hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)
    || !hasWorkspaceFeature(org, "inventory_management", "unit_conversions")) return;
  const conversionId = String(formData.get("conversion_id") ?? "");
  const isActive = String(formData.get("is_active") ?? "") === "true";
  if (!conversionId) return;
  const supabase = await createClient();
  await supabase.rpc("set_product_unit_conversion_active", {
    p_organization_id: org.orgId,
    p_conversion_id: conversionId,
    p_is_active: isActive,
  });
  revalidatePath("/unit-conversions");
  revalidatePath("/purchases/receiving");
}
