import type { UserRole } from "@/lib/supabase/database.types";

export type NavItem = {
  label: string;
  icon: string;
  href: string;
  /** Roles allowed to see this item. Omit = everyone. */
  roles?: UserRole[];
  /** Business modules required before workspace members can open this route. */
  moduleKeys?: string[];
  /** Inventory feature required before workspace members can see this route. */
  featureKey?: string;
  /** When true the route isn't built yet — rendered as a non-navigating stub. */
  stub?: boolean;
};

export type NavGroup = {
  /** Section label shown above the group (omit for the top Overview group). */
  title?: string;
  items: NavItem[];
};

// Role sets — keep the nav table readable.
const MGR: UserRole[] = ["owner", "admin", "manager"];
const MGR_ACC: UserRole[] = ["owner", "admin", "manager", "accountant"];
const FIN: UserRole[] = ["owner", "admin", "accountant"];
const ADMIN: UserRole[] = ["owner", "admin"];
const POS: UserRole[] = ["owner", "admin", "manager", "staff", "cashier"];
// Cashiers settle payments, so they see Orders too (but not the Sales dashboard).
const ORDERS: UserRole[] = ["owner", "admin", "manager", "accountant", "cashier"];

/** Grouped primary navigation. `roles` gates visibility; omit = everyone. */
export const navGroups: NavGroup[] = [
  {
    items: [{ label: "Dashboard", icon: "dashboard", href: "/dashboard" }],
  },
  {
    title: "Catalog",
    items: [
      { label: "Products", icon: "inventory_2", href: "/products", moduleKeys: ["inventory_management"] },
      { label: "Categories", icon: "category", href: "/categories", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "category_management" },
      { label: "Brands", icon: "sell", href: "/brands", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "brand_management" },
      { label: "Units", icon: "straighten", href: "/units", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "unit_management" },
      { label: "Bundles", icon: "widgets", href: "/bundles", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "product_bundles" },
      { label: "Barcodes", icon: "qr_code_2", href: "/barcodes", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "barcode_labels" },
    ],
  },
  {
    title: "Inventory",
    items: [
      { label: "Warehouses", icon: "warehouse", href: "/warehouse", roles: MGR, moduleKeys: ["inventory_management"] },
      { label: "Locations", icon: "location_on", href: "/locations", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "warehouse_locations" },
      { label: "Stock Movements", icon: "sync_alt", href: "/stock-movements", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "stock_history" },
      { label: "Transfers", icon: "swap_horiz", href: "/transfers", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "stock_transfers" },
      { label: "Stocktake", icon: "fact_check", href: "/stocktake", roles: MGR, moduleKeys: ["inventory_management"], featureKey: "stocktakes" },
    ],
  },
  {
    title: "Sales",
    items: [
      { label: "Sales", icon: "trending_up", href: "/sales", roles: MGR_ACC, moduleKeys: ["sales_management"] },
      { label: "Point of Sale", icon: "point_of_sale", href: "/pos", roles: POS, moduleKeys: ["sales_management"] },
      { label: "Orders", icon: "receipt_long", href: "/orders", roles: ORDERS, moduleKeys: ["sales_management"] },
    ],
  },
  {
    title: "Customers",
    items: [
      { label: "Customers", icon: "groups", href: "/customers", moduleKeys: ["customer_management"] },
      { label: "Loyalty", icon: "loyalty", href: "/loyalty", roles: MGR, moduleKeys: ["loyalty"] },
    ],
  },
  {
    title: "Purchasing",
    items: [
      { label: "Purchases", icon: "shopping_cart", href: "/purchases", roles: MGR, moduleKeys: ["purchasing"] },
      { label: "Suppliers", icon: "storefront", href: "/suppliers", roles: MGR, moduleKeys: ["purchasing"] },
      { label: "Requests for Quote", icon: "request_quote", href: "/rfq", roles: MGR, moduleKeys: ["purchasing"] },
      { label: "Shipping", icon: "local_shipping", href: "/shipping", roles: MGR, moduleKeys: ["purchasing"] },
    ],
  },
  {
    title: "Finance",
    items: [
      { label: "Finance", icon: "payments", href: "/finance", roles: FIN, moduleKeys: ["finance"] },
      { label: "Reports", icon: "analytics", href: "/reports", roles: MGR_ACC, moduleKeys: ["business_reporting"] },
    ],
  },
  {
    title: "Intelligence",
    items: [{ label: "AI Intelligence", icon: "psychology", href: "/ai", roles: MGR_ACC, moduleKeys: ["ai_intelligence"] }],
  },
  {
    title: "Administration",
    items: [
      { label: "Overview", icon: "admin_panel_settings", href: "/admin", roles: ADMIN },
      { label: "Roles & Permissions", icon: "manage_accounts", href: "/roles", roles: ADMIN },
      { label: "Workspace", icon: "business", href: "/workspace", roles: ADMIN },
      { label: "Timesheets", icon: "schedule", href: "/timesheets", moduleKeys: ["workforce"] },
      { label: "Audit Logs", icon: "receipt_long", href: "/logs", roles: ADMIN },
    ],
  },
];

/** Main navigation destination shared by workspace and platform administrators. */
export const settingsNav: NavItem = { label: "Settings", icon: "tune", href: "/settings" };

/** Does a role have access to an item with these `roles`? (undefined = all). */
export function roleCan(role: UserRole | undefined, roles?: UserRole[]): boolean {
  if (!roles) return true;
  return !!role && roles.includes(role);
}
