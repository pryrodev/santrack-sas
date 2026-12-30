"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceFeature, hasWorkspaceModule } from "@/lib/org";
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
  const tracksBatches = hasWorkspaceFeature(org, "inventory_management", "batch_lot_tracking");
  const tracksExpiry = hasWorkspaceFeature(org, "inventory_management", "expiry_tracking");
  const batchNumber = String(formData.get("batch_number") ?? "").trim() || null;
  const expiryDate = String(formData.get("expiry_date") ?? "").trim() || null;
  const unitConversionId = String(formData.get("unit_conversion_id") ?? "").trim();
  const qualityHold = formData.get("quality_hold") === "on";
  const serialNumbers = String(formData.get("serial_numbers") ?? "").split(/[\r\n,]+/).map((value) => value.trim()).filter(Boolean);
  const tracksSerials = hasWorkspaceFeature(org, "inventory_management", "serial_tracking");
  if (!productId) return { ok: false, error: "Select a product." };
  if (!warehouseId) return { ok: false, error: "Select a warehouse." };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Quantity must be greater than zero." };
  if (!Number.isFinite(unitCost) || unitCost < 0) return { ok: false, error: "Enter a valid unit cost." };
  if (tracksBatches && !batchNumber) return { ok: false, error: "Enter the batch or lot number for this receipt." };
  if (tracksExpiry && !expiryDate) return { ok: false, error: "Enter the expiry or best-before date for this receipt." };
  if (!tracksBatches && batchNumber) return { ok: false, error: "Batch tracking is not enabled for this workspace." };
  if (!tracksExpiry && expiryDate) return { ok: false, error: "Expiry tracking is not enabled for this workspace." };
  if (qualityHold && !hasWorkspaceFeature(org, "inventory_management", "quality_control")) return { ok: false, error: "Quality control is not enabled for this workspace." };
  if (tracksSerials && serialNumbers.length === 0) return { ok: false, error: "Enter one serial number for each received base unit." };
  if (!tracksSerials && serialNumbers.length > 0) return { ok: false, error: "Serial tracking is not enabled for this workspace." };

  const supabase = await createClient();
  let baseQuantity = quantity;
  let baseUnitCost = unitCost;
  if (unitConversionId) {
    if (!hasWorkspaceFeature(org, "inventory_management", "unit_conversions")) return { ok: false, error: "Unit conversions are not enabled for this workspace." };
    const { data: conversion, error: conversionError } = await supabase
      .from("product_unit_conversions")
      .select("product_id, base_units_per_pack, is_active")
      .eq("organization_id", org.orgId)
      .eq("id", unitConversionId)
      .maybeSingle();
    if (conversionError || !conversion || !conversion.is_active || conversion.product_id !== productId) {
      return { ok: false, error: "Choose a valid active pack size for the selected product." };
    }
    baseQuantity = quantity * conversion.base_units_per_pack;
    baseUnitCost = unitCost / conversion.base_units_per_pack;
    if (!Number.isSafeInteger(baseQuantity)) return { ok: false, error: "Converted stock quantity is too large." };
  }
  if (tracksSerials && serialNumbers.length !== baseQuantity) return { ok: false, error: `Enter exactly ${baseQuantity} serial numbers after unit conversion.` };
  const receiptArgs = {
    p_organization_id: org.orgId,
    p_product_id: productId,
    p_warehouse_id: warehouseId,
    p_quantity: baseQuantity,
    p_unit_cost: baseUnitCost,
    p_supplier_id: supplierId,
  };
  const { data: poNumber, error } = await supabase.rpc("receive_purchase_stock_integrated", {
    ...receiptArgs,
    p_batch_number: batchNumber,
    p_expiry_date: expiryDate,
    p_quality_hold: qualityHold,
    p_serial_numbers: serialNumbers,
  });
  if (error || !poNumber) return { ok: false, error: error?.message ?? "Could not receive purchase." };

  revalidatePath("/warehouse");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  revalidatePath("/finance");
  revalidatePath("/purchases");
  revalidatePath("/stock-movements");
  revalidatePath("/purchases/receiving");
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
