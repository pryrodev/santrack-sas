"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg, hasWorkspaceModule } from "@/lib/org";
import { canSettlePayments } from "@/lib/rbac";

export type CheckoutItem = {
  productId: string;
  quantity: number;
  unitPrice: number;
};

export type CheckoutResult =
  | { ok: true; orderNumber: string; total: number; due: boolean }
  | { ok: false; error: string };

/**
 * Records a POS sale for the signed-in user's org.
 *  - Staff (or no account selected) → a DUE order: stock leaves, no cash counted,
 *    settled later by a cashier/accountant.
 *  - A permitted role selecting an account → a PAID order routed into that account.
 * Then: sales_order + items, inventory decrement, "sale" movement per line, and
 * (for paid orders) an income transaction tagged with the account. RLS-scoped.
 */
export async function checkout(
  items: CheckoutItem[],
  accountId: string | null,
  customerId?: string | null,
): Promise<CheckoutResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceModule(org, "sales_management")) return { ok: false, error: "Sales Management is not enabled for this workspace." };

  const clean = items.filter((item) => Number.isInteger(item.quantity) && item.quantity > 0);
  if (clean.length === 0) return { ok: false, error: "Cart is empty." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkout_sale", {
    p_organization_id: org.orgId,
    p_items: clean.map(({ productId, quantity }) => ({ product_id: productId, quantity })),
    p_account_id: canSettlePayments(org.role) ? accountId : null,
    p_customer_id: customerId ?? null,
  });
  const sale = data?.[0];
  if (error || !sale) return { ok: false, error: error?.message ?? "Could not complete the sale." };

  revalidatePath("/dashboard");
  revalidatePath("/products");
  revalidatePath("/warehouse");
  revalidatePath("/finance");
  revalidatePath("/pos");
  revalidatePath("/orders");
  revalidatePath("/reservations");
  revalidatePath("/bins");
  revalidatePath("/variants");
  revalidatePath("/serials");
  revalidatePath("/purchases/receiving");
  revalidatePath("/inventory-valuation");
  return { ok: true, orderNumber: sale.order_number, total: Number(sale.total), due: sale.due };
}
export type PayResult = { ok: true } | { ok: false; error: string };

/**
 * Records a payment against a due order into a chosen account. Supports partial
 * payments: the amount is posted as income and, once cumulative payments cover
 * the order total, the order is marked completed. Only a cashier/accountant (or
 * an owner/admin/manager) may take payment — staff cannot.
 *
 * @param amount  the amount being paid now; omit/0 = pay the full remaining balance.
 */
export async function markSalePaid(
  orderId: string,
  _orderNumber: string,
  accountId: string,
  amount?: number,
): Promise<PayResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!hasWorkspaceModule(org, "sales_management")) return { ok: false, error: "Sales Management is not enabled for this workspace." };
  if (!canSettlePayments(org.role)) return { ok: false, error: "Only a cashier or accountant can take payments." };
  if (!accountId) return { ok: false, error: "Choose the account the payment was received into." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("settle_sales_order", {
    p_organization_id: org.orgId,
    p_order_id: orderId,
    p_account_id: accountId,
    p_amount: amount ?? null,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/finance");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { ok: true };
}
/**
 * Form-action wrapper for markSalePaid. Using a real server action as the form
 * `action` makes revalidatePath auto-refresh the Orders list on success — the
 * reliable refresh path in this app (vs. a manual router.refresh()).
 */
export async function settleOrderAction(_prev: PayResult | null, formData: FormData): Promise<PayResult> {
  const orderId = String(formData.get("orderId") ?? "");
  const orderNumber = String(formData.get("orderNumber") ?? "");
  const accountId = String(formData.get("accountId") ?? "");
  const amountRaw = String(formData.get("amount") ?? "").trim();
  const amount = amountRaw ? Number(amountRaw) : undefined;
  return markSalePaid(orderId, orderNumber, accountId, amount);
}
