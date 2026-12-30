"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

export async function createProductVariant(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES) || !hasWorkspaceFeature(org, "inventory_management", "product_variants")) return { ok: false, error: "Product variants are not enabled or you lack permission." };
  const productId = String(formData.get("product_id") ?? "");
  const sku = String(formData.get("sku") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const barcode = String(formData.get("barcode") ?? "").trim() || null;
  if (!productId || !sku || !name) return { ok: false, error: "Choose a product and enter a variant name and SKU." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_product_variant", {
    p_organization_id: org.orgId, p_product_id: productId, p_sku: sku,
    p_barcode: barcode, p_name: name, p_option_values: {},
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/variants");
  return { ok: true, message: "Product variant created." };
}

export async function setVariantStock(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES) || !hasWorkspaceFeature(org, "inventory_management", "product_variants")) return { ok: false, error: "Product variants are not enabled or you lack permission." };
  const variantId = String(formData.get("variant_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  if (!variantId || !warehouseId || !Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "Choose a variant and warehouse and enter a valid quantity." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_product_variant_stock", {
    p_organization_id: org.orgId, p_variant_id: variantId, p_warehouse_id: warehouseId, p_quantity: quantity,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/variants");
  return { ok: true, message: "Variant quantity saved." };
}
