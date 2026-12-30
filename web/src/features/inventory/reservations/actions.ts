"use server";

import { revalidatePath } from "next/cache";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/CrudDialog";

export async function createReservation(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to reserve stock." };
  if (!hasWorkspaceFeature(org, "inventory_management", "stock_reservations")) return { ok: false, error: "Stock reservations are not enabled for this workspace." };
  const productId = String(formData.get("product_id") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? ""), 10);
  const reference = String(formData.get("reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const expiryRaw = String(formData.get("expires_at") ?? "").trim();
  if (!productId || !Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Choose a product and enter a valid quantity." };
  const expiryMillis = expiryRaw ? Date.parse(expiryRaw) : Number.NaN;
  if (expiryRaw && Number.isNaN(expiryMillis)) return { ok: false, error: "Enter a valid expiry date." };
  const expiresAt = expiryRaw ? new Date(expiryMillis).toISOString() : null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_inventory_reservation", {
    p_organization_id: org.orgId,
    p_product_id: productId,
    p_quantity: quantity,
    p_reference: reference,
    p_notes: notes,
    p_expires_at: expiresAt,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/reservations");
  revalidatePath("/warehouse");
  return { ok: true, message: "Stock reserved." };
}

export async function updateReservationStatus(formData: FormData): Promise<void> {
  const org = await getActiveOrg();
  if (!org || !hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)
    || !hasWorkspaceFeature(org, "inventory_management", "stock_reservations")) return;
  const reservationId = String(formData.get("reservation_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!reservationId || (status !== "released" && status !== "fulfilled")) return;
  const supabase = await createClient();
  await supabase.rpc("set_inventory_reservation_status", {
    p_organization_id: org.orgId,
    p_reservation_id: reservationId,
    p_status: status,
  });
  revalidatePath("/reservations");
  revalidatePath("/warehouse");
}
