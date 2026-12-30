export const INVENTORY_FEATURES = [
  {
    key: "category_management",
    name: "Product categories",
    description: "Create and maintain product category hierarchies.",
    defaultEnabled: false,
  },
  {
    key: "brand_management",
    name: "Product brands",
    description: "Maintain manufacturer and brand records.",
    defaultEnabled: false,
  },
  {
    key: "unit_management",
    name: "Units of measure",
    description: "Maintain measurement units used by products.",
    defaultEnabled: false,
  },
  {
    key: "product_bundles",
    name: "Product bundles",
    description: "Create kits that group products under a single SKU.",
    defaultEnabled: false,
  },
  {
    key: "barcode_labels",
    name: "Barcodes and labels",
    description: "View and print barcode labels for products.",
    defaultEnabled: false,
  },
  {
    key: "warehouse_locations",
    name: "Warehouse locations",
    description: "Create and manage warehouse locations.",
    defaultEnabled: false,
  },
  {
    key: "stocktakes",
    name: "Stocktakes",
    description: "Reconcile recorded quantities with physical counts.",
    defaultEnabled: true,
  },
  {
    key: "stock_transfers",
    name: "Stock transfers",
    description: "Move stock between workspace locations.",
    defaultEnabled: true,
  },
  {
    key: "stock_history",
    name: "Stock movement history",
    description: "View the history of receiving, sales, and inventory changes.",
    defaultEnabled: true,
  },
  {
    key: "bulk_import",
    name: "Bulk product import",
    description: "Import products and opening stock from a spreadsheet.",
    defaultEnabled: true,
  },
  {
    key: "batch_lot_tracking",
    name: "Batch and lot traceability",
    description: "Record supplier batch numbers and quantities during stock receiving.",
    defaultEnabled: false,
  },
  {
    key: "expiry_tracking",
    name: "Expiry and best-before dates",
    description: "Record expiry dates on received batches and review dated stock.",
    defaultEnabled: false,
  },
  {
    key: "replenishment_planning",
    name: "Replenishment planning",
    description: "See reorder recommendations based on stock and each product's reorder point.",
    defaultEnabled: false,
  },
  {
    key: "unit_conversions",
    name: "Unit conversions and packaging",
    description: "Define product pack sizes and receive whole packs as base stock units.",
    defaultEnabled: false,
  },
  {
    key: "inventory_valuation",
    name: "Inventory valuation",
    description: "Estimate on-hand value using current product cost prices.",
    defaultEnabled: false,
  },
  {
    key: "stock_reservations",
    name: "Reservations and availability",
    description: "Reserve stock manually and review reserved and available quantities.",
    defaultEnabled: false,
  },
  {
    key: "bin_locations",
    name: "Zones and bin locations",
    description: "Create warehouse zones and assign on-hand quantities to bins.",
    defaultEnabled: false,
  },
  {
    key: "product_variants",
    name: "Product variants",
    description: "Maintain variant SKUs, barcodes, and per-warehouse quantity breakdowns.",
    defaultEnabled: false,
  },
  {
    key: "quality_control",
    name: "Quality status and holds",
    description: "Place stock on quality hold, then release or discard it after inspection.",
    defaultEnabled: false,
  },
  {
    key: "serial_tracking",
    name: "Serial number tracking",
    description: "Register individual units and record their in-stock, sold, return, damage, and hold status.",
    defaultEnabled: false,
  },
] as const;

export type InventoryFeatureKey = (typeof INVENTORY_FEATURES)[number]["key"];

export function isInventoryFeatureKey(value: string): value is InventoryFeatureKey {
  return INVENTORY_FEATURES.some((feature) => feature.key === value);
}

export function defaultInventoryFeatureEnabled(featureKey: string): boolean {
  return INVENTORY_FEATURES.find((feature) => feature.key === featureKey)?.defaultEnabled ?? false;
}
