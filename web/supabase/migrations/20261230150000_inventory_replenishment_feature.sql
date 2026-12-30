insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'replenishment_planning', 'Replenishment planning', 'See reorder recommendations based on stock and each product''s reorder point.', false, 70)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;
