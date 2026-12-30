-- Complete the feature catalog for projects that applied the initial company
-- grant migration before the global feature catalog was added to its source.
create table if not exists public.platform_module_features (
  module_key text not null references public.platform_modules (module_key) on delete restrict,
  feature_key text not null,
  name text not null,
  description text not null default '',
  default_enabled boolean not null default false,
  sort_order integer not null default 0,
  primary key (module_key, feature_key),
  constraint platform_module_features_inventory_module
    check (module_key = 'inventory_management'),
  constraint platform_module_features_nonempty_key
    check (length(btrim(feature_key)) > 0)
);

insert into public.platform_module_features (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'stocktakes', 'Stocktakes', 'Reconcile recorded quantities with physical counts.', true, 10),
  ('inventory_management', 'stock_transfers', 'Stock transfers', 'Move stock between workspace locations.', true, 20),
  ('inventory_management', 'stock_history', 'Stock movement history', 'View the history of receiving, sales, and inventory changes.', true, 30),
  ('inventory_management', 'bulk_import', 'Bulk product import', 'Import products and opening stock from a spreadsheet.', true, 40)
on conflict (module_key, feature_key) do nothing;

alter table public.platform_module_features enable row level security;
revoke all on public.platform_module_features from anon, authenticated;
drop policy if exists "authenticated users read module feature catalog" on public.platform_module_features;
create policy "authenticated users read module feature catalog"
  on public.platform_module_features
  for select
  to authenticated
  using (true);
grant select on public.platform_module_features to authenticated;

alter table public.organization_module_features
  drop constraint if exists organization_module_features_known_feature;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.organization_module_features'::regclass
      and conname = 'organization_module_features_catalog_fk'
  ) then
    alter table public.organization_module_features
      add constraint organization_module_features_catalog_fk
      foreign key (module_key, feature_key)
      references public.platform_module_features (module_key, feature_key)
      on delete restrict;
  end if;
end;
$$;

create or replace function public.has_org_module_feature(
  p_organization_id uuid,
  p_module_key text,
  p_feature_key text
)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select public.has_org_modules(p_organization_id, array[p_module_key])
    and coalesce((
      select feature.enabled
      from public.organization_module_features feature
      where feature.organization_id = p_organization_id
        and feature.module_key = p_module_key
        and feature.feature_key = p_feature_key
    ), (
      select catalog.default_enabled
      from public.platform_module_features catalog
      where catalog.module_key = p_module_key
        and catalog.feature_key = p_feature_key
    ), false);
$$;

revoke execute on function public.has_org_module_feature(uuid, text, text) from public, anon;
grant execute on function public.has_org_module_feature(uuid, text, text) to authenticated;
