insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'product_variants', 'Product variants', 'Maintain variant SKUs, barcodes, and per-warehouse quantity breakdowns.', false, 120)
on conflict (module_key, feature_key) do update
set name = excluded.name, description = excluded.description,
    default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null,
  barcode text,
  name text not null,
  option_values jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_sku_unique unique (organization_id, sku),
  constraint product_variants_name_not_empty check (length(btrim(name)) > 0),
  constraint product_variants_options_object check (jsonb_typeof(option_values) = 'object')
);
create index if not exists product_variants_product_idx on public.product_variants (organization_id, product_id, is_active);

create table if not exists public.product_variant_stock (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint product_variant_stock_unique unique (variant_id, warehouse_id)
);

alter table public.product_variants enable row level security;
alter table public.product_variant_stock enable row level security;
revoke all on public.product_variants, public.product_variant_stock from anon, authenticated;
drop policy if exists "workspace members read product variants" on public.product_variants;
create policy "workspace members read product variants" on public.product_variants for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'product_variants'));
drop policy if exists "workspace members read variant stock" on public.product_variant_stock;
create policy "workspace members read variant stock" on public.product_variant_stock for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'product_variants'));
grant select on public.product_variants, public.product_variant_stock to authenticated;

create or replace function public.create_product_variant(
  p_organization_id uuid, p_product_id uuid, p_sku text, p_barcode text, p_name text, p_option_values jsonb default '{}'::jsonb
)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'product_variants') then
    raise exception 'You do not have permission to manage product variants.' using errcode = '42501';
  end if;
  if nullif(btrim(p_sku), '') is null or nullif(btrim(p_name), '') is null or jsonb_typeof(p_option_values) <> 'object' then
    raise exception 'Enter a variant name and SKU.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and organization_id = p_organization_id) then
    raise exception 'Product not found.' using errcode = 'P0002';
  end if;
  insert into public.product_variants (organization_id, product_id, sku, barcode, name, option_values)
  values (p_organization_id, p_product_id, upper(btrim(p_sku)), nullif(btrim(p_barcode), ''), btrim(p_name), p_option_values)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_product_variant_stock(
  p_organization_id uuid, p_variant_id uuid, p_warehouse_id uuid, p_quantity integer
)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_product_id uuid; v_on_hand integer; v_other_variants integer;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'product_variants') then
    raise exception 'You do not have permission to update variant stock.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 0 then raise exception 'Variant quantity cannot be negative.' using errcode = '22023'; end if;
  select product_id into v_product_id from public.product_variants
  where id = p_variant_id and organization_id = p_organization_id and is_active for update;
  if not found then raise exception 'Active variant not found.' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id) then
    raise exception 'Warehouse not found.' using errcode = 'P0002';
  end if;
  select quantity into v_on_hand from public.inventory_levels
  where organization_id = p_organization_id and product_id = v_product_id and warehouse_id = p_warehouse_id for update;
  if not found then v_on_hand := 0; end if;
  select coalesce(sum(quantity), 0) into v_other_variants from public.product_variant_stock
  where organization_id = p_organization_id and warehouse_id = p_warehouse_id and variant_id in (
    select id from public.product_variants where organization_id = p_organization_id and product_id = v_product_id
  ) and variant_id <> p_variant_id;
  if v_other_variants + p_quantity > v_on_hand then
    raise exception 'Only % unassigned product units remain at this warehouse.', greatest(v_on_hand - v_other_variants, 0) using errcode = '23514';
  end if;
  insert into public.product_variant_stock (organization_id, variant_id, warehouse_id, quantity)
  values (p_organization_id, p_variant_id, p_warehouse_id, p_quantity)
  on conflict (variant_id, warehouse_id) do update set quantity = excluded.quantity, updated_at = now();
end;
$$;

revoke execute on function public.create_product_variant(uuid, uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.create_product_variant(uuid, uuid, text, text, text, jsonb) to authenticated;
revoke execute on function public.set_product_variant_stock(uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.set_product_variant_stock(uuid, uuid, uuid, integer) to authenticated;
