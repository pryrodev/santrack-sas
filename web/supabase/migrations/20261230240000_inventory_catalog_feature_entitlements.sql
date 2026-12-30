-- Make inventory catalog areas assignable per workspace as well as optional
-- stock workflows. Core product and warehouse overview access remains on the
-- Inventory module itself.
insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'category_management', 'Product categories', 'Create and maintain product category hierarchies.', false, 5),
  ('inventory_management', 'brand_management', 'Product brands', 'Maintain manufacturer and brand records.', false, 6),
  ('inventory_management', 'unit_management', 'Units of measure', 'Maintain measurement units used by products.', false, 7),
  ('inventory_management', 'product_bundles', 'Product bundles', 'Create kits that group products under a single SKU.', false, 8),
  ('inventory_management', 'barcode_labels', 'Barcodes and labels', 'View and print barcode labels for products.', false, 9),
  ('inventory_management', 'warehouse_locations', 'Warehouse locations', 'Create and manage warehouse locations.', false, 10)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;
