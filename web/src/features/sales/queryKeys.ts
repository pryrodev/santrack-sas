export const salesKeys = {
  all: ["sales"] as const,
  orders: () => [...salesKeys.all, "orders"] as const,
  orderList: (organizationId: string, limit = 100) =>
    [...salesKeys.orders(), organizationId, limit] as const,
  order: (organizationId: string, orderId: string) =>
    [...salesKeys.all, "order", organizationId, orderId] as const,
  analytics: (organizationId: string, period?: string) =>
    [...salesKeys.all, "analytics", organizationId, period ?? "default"] as const,
};
