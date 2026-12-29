"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceModule } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";

export type ReceiveResult = { ok: true; poNumber: string } | { ok: false; error: string };
export type ActionResult = { ok: true } | { ok: false; error: string };

export async function receiveStock(formData: FormData): Promise<ReceiveResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to receive purchases." };
  if (!hasWorkspaceModule(org, "purchasing")) return { ok: false, error: "Purchasing is not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? "0"), 10);
  const unitCost = Number.parseFloat(String(formData.get("unit_cost") ?? "0"));
  const supplierId = String(formData.get("supplier_id") ?? "") || null;
  if (!productId) return { ok: false, error: "Select a product." };
  if (!warehouseId) return { ok: false, error: "Select a warehouse." };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Quantity must be greater than zero." };
  if (!Number.isFinite(unitCost) || unitCost < 0) return { ok: false, error: "Enter a valid unit cost." };

  const supabase = await createClient();
  const { data: poNumber, error } = await supabase.rpc("receive_purchase_stock", {
    p_organization_id: org.orgId,
    p_product_id: productId,
    p_warehouse_id: warehouseId,
    p_quantity: quantity,
    p_unit_cost: unitCost,
    p_supplier_id: supplierId,
  });
  if (error || !poNumber) return { ok: false, error: error?.message ?? "Could not receive purchase." };

  revalidatePath("/warehouse");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  revalidatePath("/finance");
  revalidatePath("/purchases");
  revalidatePath("/stock-movements");
  return { ok: true, poNumber };
}

export async function createRfq(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage purchasing." };
  if (!hasWorkspaceModule(org, "purchasing")) return { ok: false, error: "Purchasing is not enabled for this workspace." };

  const supplierId = String(formData.get("supplier_id") ?? "") || null;
  const productId = String(formData.get("product_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  const unitCost = Number.parseFloat(String(formData.get("unit_cost") ?? "0"));
  if (!productId) return { ok: false, error: "Select a product." };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Enter a valid quantity." };
  if (!Number.isFinite(unitCost) || unitCost < 0) return { ok: false, error: "Enter a valid unit cost." };

  const supabase = await createClient();
  const poNumber = `RFQ-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const { data: po, error: poError } = await supabase.from("purchase_orders").insert({
    organization_id: org.orgId,
    po_number: poNumber,
    supplier_id: supplierId,
    status: "draft",
    total: Math.round(unitCost * quantity * 100) / 100,
    user_id: org.userId,
  }).select("id").single();
  if (poError || !po) return { ok: false, error: poError?.message ?? "Could not create the RFQ." };

  const { error: itemError } = await supabase.from("purchase_order_items").insert({
    organization_id: org.orgId,
    purchase_order_id: po.id,
    product_id: productId,
    quantity,
    unit_cost: unitCost,
  });
  if (itemError) return { ok: false, error: itemError.message };
  revalidatePath("/rfq");
  revalidatePath("/purchases");
  return { ok: true };
}
