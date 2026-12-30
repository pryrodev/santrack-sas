"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceFeature, hasWorkspaceModule } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";

export type ActionResult = { ok: true } | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Stocktake — reconcile a physical count to an adjustment movement
// ---------------------------------------------------------------------------
export async function recordStocktake(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage inventory." };
  if (!hasWorkspaceModule(org, "inventory_management")) return { ok: false, error: "Inventory Management is not enabled for this workspace." };
  if (!hasWorkspaceFeature(org, "inventory_management", "stocktakes")) return { ok: false, error: "Stocktakes are not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const counted = parseInt(String(formData.get("counted") ?? ""), 10);
  if (!productId || !warehouseId) return { ok: false, error: "Select a product and warehouse." };
  if (!Number.isFinite(counted) || counted < 0) return { ok: false, error: "Enter a valid counted quantity." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_inventory_operations", {
    p_organization_id: org.orgId,
    p_operations: [{
      product_id: productId,
      warehouse_id: warehouseId,
      operation: "set",
      movement_type: "adjustment",
      quantity: counted,
      reference: `Stocktake counted ${counted}`,
    }],
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/stocktake");
  revalidatePath("/products");
  revalidatePath("/warehouse");
  revalidatePath("/stock-movements");
  revalidatePath("/bins");
  revalidatePath("/variants");
  revalidatePath("/serials");
  revalidatePath("/inventory-valuation");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Transfer — move stock between two warehouses
// ---------------------------------------------------------------------------
export async function transferStock(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage inventory." };
  if (!hasWorkspaceModule(org, "inventory_management")) return { ok: false, error: "Inventory Management is not enabled for this workspace." };
  if (!hasWorkspaceFeature(org, "inventory_management", "stock_transfers")) return { ok: false, error: "Stock transfers are not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const fromId = String(formData.get("from_warehouse_id") ?? "");
  const toId = String(formData.get("to_warehouse_id") ?? "");
  const qty = parseInt(String(formData.get("quantity") ?? ""), 10);
  const unitConversionId = String(formData.get("unit_conversion_id") ?? "").trim();

  if (!productId || !fromId || !toId) return { ok: false, error: "Select product, source and destination." };
  if (fromId === toId) return { ok: false, error: "Source and destination must differ." };
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: "Enter a valid quantity." };

  const supabase = await createClient();
  let baseQuantity = qty;
  if (unitConversionId) {
    if (!hasWorkspaceFeature(org, "inventory_management", "unit_conversions")) return { ok: false, error: "Unit conversions are not enabled for this workspace." };
    const { data: conversion, error: conversionError } = await supabase.from("product_unit_conversions")
      .select("product_id, base_units_per_pack, is_active").eq("organization_id", org.orgId).eq("id", unitConversionId).maybeSingle();
    if (conversionError || !conversion || !conversion.is_active || conversion.product_id !== productId) return { ok: false, error: "Choose an active pack size for the selected product." };
    baseQuantity = qty * conversion.base_units_per_pack;
    if (!Number.isSafeInteger(baseQuantity)) return { ok: false, error: "Converted stock quantity is too large." };
  }
  const ref = `TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { error } = await supabase.rpc("apply_inventory_operations", {
    p_organization_id: org.orgId,
    p_operations: [
      { product_id: productId, warehouse_id: fromId, operation: "subtract", movement_type: "transfer", quantity: baseQuantity, reference: `${ref} (out)` },
      { product_id: productId, warehouse_id: toId, operation: "add", movement_type: "transfer", quantity: baseQuantity, reference: `${ref} (in)` },
    ],
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/transfers");
  revalidatePath("/products");
  revalidatePath("/warehouse");
  revalidatePath("/stock-movements");
  revalidatePath("/bins");
  revalidatePath("/variants");
  revalidatePath("/serials");
  revalidatePath("/inventory-valuation");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Return — put stock back and record a refund
// ---------------------------------------------------------------------------
export async function recordReturn(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage returns." };
  if (!hasWorkspaceModule(org, "sales_management")) return { ok: false, error: "Sales Management is not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  const refund = Number.parseFloat(String(formData.get("refund") ?? "0"));
  const reason = String(formData.get("reason") ?? "").trim() || "Customer return";
  if (!productId || !warehouseId) return { ok: false, error: "Select a product and warehouse." };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Enter a valid quantity." };
  if (!Number.isFinite(refund) || refund < 0) return { ok: false, error: "Enter a valid refund amount." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_sales_return", {
    p_organization_id: org.orgId,
    p_product_id: productId,
    p_warehouse_id: warehouseId,
    p_quantity: quantity,
    p_refund: refund,
    p_reason: reason,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/sales/returns");
  revalidatePath("/products");
  revalidatePath("/warehouse");
  revalidatePath("/finance");
  revalidatePath("/stock-movements");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Purchase return — send received goods back to a supplier (stock leaves)
// ---------------------------------------------------------------------------
export async function returnToSupplier(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage purchasing." };
  if (!hasWorkspaceModule(org, "purchasing")) return { ok: false, error: "Purchasing is not enabled for this workspace." };

  const productId = String(formData.get("product_id") ?? "");
  const warehouseId = String(formData.get("warehouse_id") ?? "");
  const qty = parseInt(String(formData.get("quantity") ?? ""), 10);
  const reasonInput = String(formData.get("reason") ?? "").trim();
  const supplier = String(formData.get("supplier") ?? "").trim();
  const reason = [reasonInput || "Returned to supplier", supplier && `→ ${supplier}`].filter(Boolean).join(" ");

  if (!productId || !warehouseId) return { ok: false, error: "Select a product and warehouse." };
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: "Enter a valid quantity." };

  const supabase = await createClient();
  const ref = `PRET-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { error } = await supabase.rpc("apply_inventory_operations", {
    p_organization_id: org.orgId,
    p_operations: [{
      product_id: productId,
      warehouse_id: warehouseId,
      operation: "subtract",
      movement_type: "supplier_return",
      quantity: qty,
      reference: `${ref} — ${reason} (return to supplier)`,
    }],
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/purchases/returns");
  revalidatePath("/products");
  revalidatePath("/warehouse");
  revalidatePath("/stock-movements");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// RFQ — create a draft purchase order (request for quote)
// ---------------------------------------------------------------------------
export async function createRfq(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage purchasing." };
  if (!hasWorkspaceModule(org, "purchasing")) return { ok: false, error: "Purchasing is not enabled for this workspace." };

  const supplierId = String(formData.get("supplier_id") ?? "") || null;
  const productId = String(formData.get("product_id") ?? "");
  const qty = parseInt(String(formData.get("quantity") ?? ""), 10);
  const unitCost = parseFloat(String(formData.get("unit_cost") ?? "0")) || 0;

  if (!productId) return { ok: false, error: "Select a product." };
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: "Enter a valid quantity." };

  const supabase = await createClient();
  const poNumber = `RFQ-${Date.now().toString().slice(-9)}`;

  const { data: po, error: poErr } = await supabase
    .from("purchase_orders")
    .insert({
      organization_id: org.orgId,
      po_number: poNumber,
      supplier_id: supplierId,
      status: "draft",
      total: Math.round(unitCost * qty * 100) / 100,
      user_id: org.userId,
    })
    .select("id")
    .single();
  if (poErr || !po) return { ok: false, error: poErr?.message ?? "Could not create the RFQ." };

  const { error: itemErr } = await supabase.from("purchase_order_items").insert({
    organization_id: org.orgId,
    purchase_order_id: po.id,
    product_id: productId,
    quantity: qty,
    unit_cost: unitCost,
  });
  if (itemErr) return { ok: false, error: itemErr.message };

  revalidatePath("/rfq");
  revalidatePath("/purchases");
  return { ok: true };
}
