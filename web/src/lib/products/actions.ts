"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceFeature, hasWorkspaceModule } from "@/lib/org";
import { getWarehouseOptions } from "@/lib/data";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import type { Json } from "@/lib/supabase/database.types";

function num(v: FormDataEntryValue | null): number {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
}

function int(v: FormDataEntryValue | null): number {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
}

function fail(msg: string): never {
  redirect(`/products/new?error=${encodeURIComponent(msg)}`);
}

/**
 * Creates a product for the signed-in user's organization, seeds initial
 * inventory per warehouse, and records an opening-stock movement for each.
 * All writes are tenant-scoped by RLS (organization_id must match membership).
 */
export async function createProduct(formData: FormData) {
  const org = await getActiveOrg();
  if (!org) redirect("/login");
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) fail("You don't have permission to manage products.");
  if (!hasWorkspaceModule(org, "inventory_management")) fail("Inventory Management is not enabled for this workspace.");

  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim();
  if (!name) fail("Product name is required.");
  if (!sku) fail("SKU is required.");

  const categoryId = String(formData.get("category_id") ?? "") || null;
  const brandId = String(formData.get("brand_id") ?? "") || null;

  const supabase = await createClient();

  const { data: product, error } = await supabase
    .from("products")
    .insert({
      organization_id: org.orgId,
      name,
      sku,
      barcode: String(formData.get("barcode") ?? "").trim() || null,
      description: String(formData.get("description") ?? "").trim() || null,
      image_url: String(formData.get("image_url") ?? "").trim() || null,
      category_id: categoryId,
      brand_id: brandId,
      cost_price: num(formData.get("cost_price")),
      retail_price: num(formData.get("retail_price")),
      min_stock: int(formData.get("min_stock")),
      reorder_point: int(formData.get("reorder_point")),
      status: "active",
    })
    .select("id")
    .single();

  if (error || !product) {
    fail(
      error?.code === "23505"
        ? `A product with SKU "${sku}" already exists.`
        : (error?.message ?? "Could not create product."),
    );
  }

  // Initial inventory per warehouse (only where a positive quantity was entered).
  const warehouses = await getWarehouseOptions(org.orgId);
  const invRows = warehouses
    .map((w) => ({ warehouse_id: w.id, quantity: int(formData.get(`qty_${w.id}`)) }))
    .filter((r) => r.quantity > 0);

  if (invRows.length > 0) {
    const { error: inventoryError } = await supabase.rpc("apply_inventory_operations", {
      p_organization_id: org.orgId,
      p_operations: invRows.map((r) => ({
        product_id: product.id,
        warehouse_id: r.warehouse_id,
        operation: "add",
        movement_type: "receiving",
        quantity: r.quantity,
        reference: "Opening stock",
      })),
    });
    if (inventoryError) {
      await supabase.from("products").delete().eq("organization_id", org.orgId).eq("id", product.id);
      fail(`Could not add opening stock: ${inventoryError.message}`);
    }
  }

  revalidatePath("/products");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/stock-movements");
  redirect("/products");
}

/** Updates a product's fields and reconciles inventory quantities per warehouse. */
export async function updateProduct(productId: string, formData: FormData) {
  const org = await getActiveOrg();
  if (!org) redirect("/login");
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) fail("You don't have permission to manage products.");
  if (!hasWorkspaceModule(org, "inventory_management")) fail("Inventory Management is not enabled for this workspace.");

  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim();
  if (!name) redirect(`/products/${productId}/edit?error=${encodeURIComponent("Product name is required.")}`);
  if (!sku) redirect(`/products/${productId}/edit?error=${encodeURIComponent("SKU is required.")}`);

  const supabase = await createClient();

  const { error } = await supabase
    .from("products")
    .update({
      name,
      sku,
      barcode: String(formData.get("barcode") ?? "").trim() || null,
      description: String(formData.get("description") ?? "").trim() || null,
      image_url: String(formData.get("image_url") ?? "").trim() || null,
      category_id: String(formData.get("category_id") ?? "") || null,
      brand_id: String(formData.get("brand_id") ?? "") || null,
      cost_price: num(formData.get("cost_price")),
      retail_price: num(formData.get("retail_price")),
      min_stock: int(formData.get("min_stock")),
      reorder_point: int(formData.get("reorder_point")),
    })
    .eq("organization_id", org.orgId)
    .eq("id", productId);

  if (error) {
    redirect(
      `/products/${productId}/edit?error=${encodeURIComponent(
        error.code === "23505" ? `SKU "${sku}" is already in use.` : error.message,
      )}`,
    );
  }

  // Manual quantity reconciliation is part of the Stocktakes feature.
  if (hasWorkspaceFeature(org, "inventory_management", "stocktakes")) {
    const warehouses = await getWarehouseOptions(org.orgId);
    const operations: Json[] = [];
    for (const w of warehouses) {
      const raw = formData.get(`qty_${w.id}`);
      if (raw === null) continue;
      const newQty = int(raw);
      if (newQty < 0) redirect(`/products/${productId}/edit?error=${encodeURIComponent("Stock quantities cannot be negative.")}`);
      operations.push({
        product_id: productId,
        warehouse_id: w.id,
        operation: "set",
        movement_type: "adjustment",
        quantity: newQty,
        reference: "Manual edit",
      });
    }
    if (operations.length) {
      const { error: inventoryError } = await supabase.rpc("apply_inventory_operations", {
        p_organization_id: org.orgId,
        p_operations: operations,
      });
      if (inventoryError) redirect(`/products/${productId}/edit?error=${encodeURIComponent(inventoryError.message)}`);
    }
  }

  revalidatePath("/products");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/stock-movements");
  redirect("/products");
}

/** Permanently deletes a product (cascades inventory + movements). */
export async function deleteProduct(productId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage products." };
  if (!hasWorkspaceModule(org, "inventory_management")) return { ok: false, error: "Inventory Management is not enabled for this workspace." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .delete()
    .eq("organization_id", org.orgId)
    .eq("id", productId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/products");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  return { ok: true };
}
