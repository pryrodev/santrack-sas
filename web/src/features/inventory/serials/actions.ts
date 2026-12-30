"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

export async function registerSerials(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES) || !hasWorkspaceFeature(org, "inventory_management", "serial_tracking")) return { ok: false, error: "Serial tracking is not enabled or you lack permission." };
  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const serialNumbers = String(formData.get("serial_numbers") ?? "").split(/[\r\n,]+/).map((item) => item.trim()).filter(Boolean);
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!productId || !warehouseId || serialNumbers.length === 0) return { ok: false, error: "Choose a product and warehouse and enter at least one serial number." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_inventory_serials", {
    p_organization_id: org.orgId, p_product_id: productId, p_warehouse_id: warehouseId,
    p_serial_numbers: serialNumbers, p_notes: notes,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/serials");
  return { ok: true, message: `${serialNumbers.length} serial number(s) registered.` };
}

export async function setSerialStatus(formData: FormData): Promise<void> {
  const org = await getActiveOrg();
  if (!org || !hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)
    || !hasWorkspaceFeature(org, "inventory_management", "serial_tracking")) return;
  const serialId = String(formData.get("serial_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!serialId || !["in_stock", "sold", "returned", "damaged", "quarantined"].includes(status)) return;
  const supabase = await createClient();
  await supabase.rpc("set_inventory_serial_status", {
    p_organization_id: org.orgId, p_serial_id: serialId, p_status: status, p_notes: null,
  });
  revalidatePath("/serials");
  revalidatePath("/warehouse");
  revalidatePath("/products");
}
