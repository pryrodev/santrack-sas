"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

function canManage(org: NonNullable<Awaited<ReturnType<typeof getActiveOrg>>>): boolean {
  return hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)
    && hasWorkspaceFeature(org, "inventory_management", "bin_locations");
}

export async function createWarehouseBin(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!canManage(org)) return { ok: false, error: "Bin locations are not enabled or you lack permission." };
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const zone = String(formData.get("zone") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  if (!warehouseId || !zone || !code || !name) return { ok: false, error: "Complete all bin fields." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_warehouse_bin", {
    p_organization_id: org.orgId, p_warehouse_id: warehouseId, p_zone: zone, p_code: code, p_name: name,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/bins");
  return { ok: true, message: "Bin created." };
}

export async function assignBinQuantity(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!canManage(org)) return { ok: false, error: "Bin locations are not enabled or you lack permission." };
  const productId = String(formData.get("product_id") ?? "");
  const binId = String(formData.get("bin_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  if (!productId || !binId || !Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "Choose a product and bin and enter a valid quantity." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_inventory_bin_quantity", {
    p_organization_id: org.orgId, p_product_id: productId, p_bin_id: binId, p_quantity: quantity,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/bins");
  return { ok: true, message: "Bin quantity updated." };
}
