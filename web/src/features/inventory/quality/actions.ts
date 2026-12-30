"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

export async function placeQualityHold(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES) || !hasWorkspaceFeature(org, "inventory_management", "quality_control")) return { ok: false, error: "Quality controls are not enabled or you lack permission." };
  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  const reason = String(formData.get("reason") ?? "").trim();
  if (!productId || !warehouseId || !Number.isInteger(quantity) || quantity <= 0 || !reason) return { ok: false, error: "Choose a product and warehouse and enter a quantity and inspection reason." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("place_inventory_quality_hold", {
    p_organization_id: org.orgId, p_product_id: productId, p_warehouse_id: warehouseId,
    p_quantity: quantity, p_reason: reason,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/quality-holds");
  revalidatePath("/warehouse");
  revalidatePath("/products");
  return { ok: true, message: "Stock placed on quality hold." };
}

export async function resolveQualityHold(formData: FormData): Promise<void> {
  const org = await getActiveOrg();
  if (!org || !hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)
    || !hasWorkspaceFeature(org, "inventory_management", "quality_control")) return;
  const holdId = String(formData.get("hold_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!holdId || (status !== "released" && status !== "discarded")) return;
  const supabase = await createClient();
  await supabase.rpc("resolve_inventory_quality_hold", {
    p_organization_id: org.orgId, p_hold_id: holdId, p_status: status,
  });
  revalidatePath("/quality-holds");
  revalidatePath("/warehouse");
  revalidatePath("/products");
}
