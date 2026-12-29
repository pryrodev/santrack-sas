/** Shared sales domain contracts. Product and inventory details stay optional so
 * the order model can serve workspaces with different sales configurations. */
export type SalesStatus = "draft" | "processing" | "completed" | "refunded" | "cancelled";
export type SalesPayment = "cash" | "card" | "mobile" | "credit" | "bank" | null;

export type SalesOrderRow = {
  id: string;
  orderNumber: string;
  customerName: string;
  total: number;
  status: SalesStatus;
  paymentMethod: SalesPayment;
  date: string;
  time: string;
  paidAmount: number;
  dueAmount: number;
  paid: boolean;
  isDue: boolean;
  partiallyPaid: boolean;
};

export type OrderItemRow = {
  name: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type OrderPayment = {
  id: string;
  amount: number;
  date: string;
  time: string;
  description: string | null;
  accountName: string | null;
};

export type SalesOrderDetail = {
  id: string;
  orderNumber: string;
  status: SalesStatus;
  paymentMethod: SalesPayment;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  createdAt: string;
  date: string;
  time: string;
  customer: { name: string; phone: string | null; email: string | null } | null;
  warehouseName: string | null;
  items: OrderItemRow[];
  payments: OrderPayment[];
  paidAmount: number;
  dueAmount: number;
  paid: boolean;
  isDue: boolean;
  partiallyPaid: boolean;
};

/** Standard order balance rules used by the order list and detail views. */
export function getSalesBalance(total: number, paidAmount: number, status: SalesStatus) {
  const dueAmount = Math.max(0, Math.round((total - paidAmount) * 100) / 100);
  const active = status !== "cancelled" && status !== "refunded";
  const paid = active && dueAmount <= 0.005;
  const isDue = active && dueAmount > 0.005;
  return {
    paidAmount: Math.round(paidAmount * 100) / 100,
    dueAmount,
    paid,
    isDue,
    partiallyPaid: isDue && paidAmount > 0.005,
  };
}
