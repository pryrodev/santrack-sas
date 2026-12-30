"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { hasWorkspaceRole, OPERATIONS_MANAGER_ROLES } from "@/lib/rbac";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function createWarehouse(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage warehouses." };
  if (!hasWorkspaceFeature(org, "inventory_management", "warehouse_locations")) return { ok: false, error: "Warehouse locations are not enabled for this workspace." };
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { ok: false, error: "Location name is required." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_warehouse", {
    p_organization_id: org.orgId,
    p_name: name,
    p_location: String(formData.get("location") ?? "").trim() || null,
    p_is_primary: formData.get("is_primary") === "on",
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/locations");
  revalidatePath("/warehouse");
  revalidatePath("/workspace");
  return { ok: true };
}

export async function deleteWarehouse(id: string): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceRole(org.role, OPERATIONS_MANAGER_ROLES)) return { ok: false, error: "You don't have permission to manage warehouses." };
  if (!hasWorkspaceFeature(org, "inventory_management", "warehouse_locations")) return { ok: false, error: "Warehouse locations are not enabled for this workspace." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_empty_warehouse", {
    p_organization_id: org.orgId,
    p_warehouse_id: id,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/locations");
  revalidatePath("/warehouse");
  revalidatePath("/workspace");
  return { ok: true };
}
