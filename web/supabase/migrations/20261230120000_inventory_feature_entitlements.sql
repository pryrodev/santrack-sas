-- Platform-managed optional feature catalog and company grants. Missing company
-- grants inherit the catalog default, preserving current behavior for seeded features.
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

create table if not exists public.organization_module_features (
  organization_id uuid not null,
  module_key text not null default 'inventory_management',
  feature_key text not null,
  enabled boolean not null default true,
  assigned_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, module_key, feature_key),
  constraint organization_module_features_inventory_module
    check (module_key = 'inventory_management'),
  constraint organization_module_features_module_fk
    foreign key (organization_id, module_key)
    references public.organization_modules (organization_id, module_key)
    on delete cascade,
  constraint organization_module_features_catalog_fk
    foreign key (module_key, feature_key)
    references public.platform_module_features (module_key, feature_key)
    on delete restrict
);

create index if not exists organization_module_features_enabled_idx
  on public.organization_module_features (organization_id, module_key, feature_key)
  where enabled;

alter table public.organization_module_features enable row level security;
revoke all on public.organization_module_features from anon, authenticated;
drop policy if exists "workspace members read module feature grants" on public.organization_module_features;
create policy "workspace members read module feature grants"
  on public.organization_module_features
  for select
  using (public.is_org_member(organization_id));
grant select on public.organization_module_features to authenticated;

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

-- Inventory users can read movement history only when that feature is granted.
-- Sales and Purchasing retain their existing access for their own workflows.
drop policy if exists "module select" on public.stock_movements;
create policy "module select" on public.stock_movements for select
  using (
    public.has_org_modules(organization_id, array['sales_management', 'purchasing'])
    or public.has_org_module_feature(organization_id, 'inventory_management', 'stock_history')
  );

-- These operations run through a SECURITY DEFINER function, so check the
-- feature grant here as well as in the workspace action and route middleware.
create or replace function public.apply_inventory_operations(
  p_organization_id uuid,
  p_operations jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.user_role;
  v_operation jsonb;
  v_product_id uuid;
  v_warehouse_id uuid;
  v_action text;
  v_movement public.movement_type;
  v_quantity integer;
  v_old_quantity integer;
  v_new_quantity integer;
  v_delta integer;
  v_reference text;
  v_found boolean;
begin
  if not public.is_org_active_member(p_organization_id) then
    raise exception 'Active workspace membership is required.' using errcode = '42501';
  end if;

  v_role := public.org_role(p_organization_id);
  if v_role not in ('owner'::public.user_role, 'admin'::public.user_role, 'manager'::public.user_role) then
    raise exception 'You do not have permission to change inventory.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_operations) <> 'array' or jsonb_array_length(p_operations) = 0 or jsonb_array_length(p_operations) > 10000 then
    raise exception 'Inventory operations must contain between 1 and 10000 rows.' using errcode = '22023';
  end if;

  for v_operation in
    select value
    from jsonb_array_elements(p_operations)
    order by value ->> 'product_id', value ->> 'warehouse_id'
  loop
    v_product_id := (v_operation ->> 'product_id')::uuid;
    v_warehouse_id := (v_operation ->> 'warehouse_id')::uuid;
    v_action := v_operation ->> 'operation';
    v_movement := (v_operation ->> 'movement_type')::public.movement_type;
    v_quantity := (v_operation ->> 'quantity')::integer;
    v_reference := nullif(v_operation ->> 'reference', '');

    if v_action is null or v_action not in ('set', 'add', 'subtract')
      or v_quantity is null or v_quantity < 0 or v_movement is null then
      raise exception 'Invalid inventory operation.' using errcode = '22023';
    end if;
    if v_action <> 'set' and v_quantity = 0 then
      raise exception 'Inventory change quantity must be greater than zero.' using errcode = '22023';
    end if;

    if not (
      (v_movement in ('sale'::public.movement_type, 'return'::public.movement_type)
        and public.has_org_modules(p_organization_id, array['sales_management']))
      or (v_movement = 'receiving'::public.movement_type
        and public.has_org_modules(p_organization_id, array['inventory_management','purchasing']))
      or (v_movement in ('transfer'::public.movement_type, 'adjustment'::public.movement_type, 'damage'::public.movement_type, 'lost'::public.movement_type)
        and public.has_org_modules(p_organization_id, array['inventory_management','purchasing']))
      or (v_movement = 'supplier_return'::public.movement_type
        and public.has_org_modules(p_organization_id, array['purchasing']))
    ) then
      raise exception 'The required business module is not enabled.' using errcode = '42501';
    end if;
    if v_movement = 'transfer'::public.movement_type
      and public.has_org_modules(p_organization_id, array['inventory_management'])
      and not public.has_org_module_feature(p_organization_id, 'inventory_management', 'stock_transfers') then
      raise exception 'Stock transfers are not enabled for this workspace.' using errcode = '42501';
    end if;
    if v_movement in ('adjustment'::public.movement_type, 'damage'::public.movement_type, 'lost'::public.movement_type)
      and public.has_org_modules(p_organization_id, array['inventory_management'])
      and not public.has_org_module_feature(p_organization_id, 'inventory_management', 'stocktakes') then
      raise exception 'Stocktakes are not enabled for this workspace.' using errcode = '42501';
    end if;

    perform 1 from public.products
      where id = v_product_id and organization_id = p_organization_id
      for update;
    if not found then raise exception 'Product not found in this workspace.' using errcode = 'P0002'; end if;

    perform 1 from public.warehouses
      where id = v_warehouse_id and organization_id = p_organization_id
      for key share;
    if not found then raise exception 'Warehouse not found in this workspace.' using errcode = 'P0002'; end if;

    select quantity into v_old_quantity
    from public.inventory_levels
    where product_id = v_product_id and warehouse_id = v_warehouse_id
      and organization_id = p_organization_id
    for update;
    v_found := found;
    v_old_quantity := coalesce(v_old_quantity, 0);

    if v_action = 'set' then
      v_new_quantity := v_quantity;
    elsif v_action = 'add' then
      v_new_quantity := v_old_quantity + v_quantity;
    else
      if not v_found or v_old_quantity < v_quantity then
        raise exception 'Not enough stock at the selected warehouse.' using errcode = '23514';
      end if;
      v_new_quantity := v_old_quantity - v_quantity;
    end if;

    if v_found then
      update public.inventory_levels
      set quantity = v_new_quantity, updated_at = now()
      where product_id = v_product_id and warehouse_id = v_warehouse_id
        and organization_id = p_organization_id;
    else
      insert into public.inventory_levels (organization_id, product_id, warehouse_id, quantity)
      values (p_organization_id, v_product_id, v_warehouse_id, v_new_quantity);
    end if;

    v_delta := v_new_quantity - v_old_quantity;
    if v_delta <> 0 then
      insert into public.stock_movements (
        organization_id, product_id, warehouse_id, type, quantity, reference, user_id
      ) values (
        p_organization_id, v_product_id, v_warehouse_id, v_movement, v_delta, v_reference, auth.uid()
      );
    end if;
  end loop;
end;
$$;

-- Supplier returns are a Purchasing workflow and remain available even when
-- the separate Inventory stocktake feature is not assigned.
create or replace function public.record_supplier_stock_return(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_quantity integer;
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Returned to supplier');
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['purchasing']) then
    raise exception 'You do not have permission to manage purchasing.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Enter a valid quantity.' using errcode = '22023';
  end if;
  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  perform 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id for key share;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;
  select quantity into v_old_quantity from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id
  for update;
  if not found or v_old_quantity < p_quantity then
    raise exception 'Not enough stock at the selected location.' using errcode = '23514';
  end if;
  update public.inventory_levels
  set quantity = v_old_quantity - p_quantity, updated_at = now()
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id;
  insert into public.stock_movements (
    organization_id, product_id, warehouse_id, type, quantity, reference, user_id
  ) values (
    p_organization_id, p_product_id, p_warehouse_id, 'adjustment', -p_quantity,
    'Supplier return — ' || v_reason, auth.uid()
  );
end;
$$;

revoke execute on function public.has_org_module_feature(uuid, text, text) from public, anon;
grant execute on function public.has_org_module_feature(uuid, text, text) to authenticated;
revoke execute on function public.apply_inventory_operations(uuid, jsonb) from public, anon;
grant execute on function public.apply_inventory_operations(uuid, jsonb) to authenticated;
revoke execute on function public.record_supplier_stock_return(uuid, uuid, uuid, integer, text) from public, anon;
grant execute on function public.record_supplier_stock_return(uuid, uuid, uuid, integer, text) to authenticated;
