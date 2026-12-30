insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'inventory_valuation', 'Inventory valuation', 'Estimate on-hand value using current product cost prices.', false, 90)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;
