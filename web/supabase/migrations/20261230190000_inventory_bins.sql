insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'bin_locations', 'Zones and bin locations', 'Create warehouse zones and assign on-hand quantities to bins.', false, 110)
on conflict (module_key, feature_key) do update
set name = excluded.name, description = excluded.description,
    default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

create table if not exists public.warehouse_bins (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  zone text not null,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint warehouse_bins_code_unique unique (organization_id, warehouse_id, code),
  constraint warehouse_bins_name_not_empty check (length(btrim(name)) > 0),
  constraint warehouse_bins_zone_not_empty check (length(btrim(zone)) > 0)
);
create index if not exists warehouse_bins_org_warehouse_idx on public.warehouse_bins (organization_id, warehouse_id, zone, code);

create table if not exists public.inventory_bin_levels (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  bin_id uuid not null references public.warehouse_bins (id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint inventory_bin_levels_bin_product_unique unique (bin_id, product_id)
);
create index if not exists inventory_bin_levels_product_idx on public.inventory_bin_levels (organization_id, product_id, warehouse_id);

alter table public.warehouse_bins enable row level security;
alter table public.inventory_bin_levels enable row level security;
revoke all on public.warehouse_bins, public.inventory_bin_levels from anon, authenticated;
drop policy if exists "workspace members read warehouse bins" on public.warehouse_bins;
create policy "workspace members read warehouse bins" on public.warehouse_bins for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'bin_locations'));
drop policy if exists "workspace members read inventory bin levels" on public.inventory_bin_levels;
create policy "workspace members read inventory bin levels" on public.inventory_bin_levels for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'bin_locations'));
grant select on public.warehouse_bins, public.inventory_bin_levels to authenticated;

create or replace function public.create_warehouse_bin(
  p_organization_id uuid, p_warehouse_id uuid, p_zone text, p_code text, p_name text
)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'bin_locations') then
    raise exception 'You do not have permission to manage bins.' using errcode = '42501';
  end if;
  if nullif(btrim(p_zone), '') is null or nullif(btrim(p_code), '') is null or nullif(btrim(p_name), '') is null then
    raise exception 'Enter a zone, bin code and bin name.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id) then
    raise exception 'Warehouse not found.' using errcode = 'P0002';
  end if;
  insert into public.warehouse_bins (organization_id, warehouse_id, zone, code, name)
  values (p_organization_id, p_warehouse_id, btrim(p_zone), upper(btrim(p_code)), btrim(p_name)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_inventory_bin_quantity(
  p_organization_id uuid, p_product_id uuid, p_bin_id uuid, p_quantity integer
)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_warehouse_id uuid;
  v_on_hand integer;
  v_assigned integer;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'bin_locations') then
    raise exception 'You do not have permission to assign stock to bins.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 0 then raise exception 'Bin quantity cannot be negative.' using errcode = '22023'; end if;
  select warehouse_id into v_warehouse_id from public.warehouse_bins
  where id = p_bin_id and organization_id = p_organization_id and is_active for update;
  if not found then raise exception 'Active bin not found.' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.products where id = p_product_id and organization_id = p_organization_id) then
    raise exception 'Product not found.' using errcode = 'P0002';
  end if;
  select quantity into v_on_hand from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = v_warehouse_id for update;
  if not found then v_on_hand := 0; end if;
  select coalesce(sum(quantity), 0) into v_assigned from public.inventory_bin_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = v_warehouse_id and bin_id <> p_bin_id;
  if v_assigned + p_quantity > v_on_hand then
    raise exception 'Only % unassigned units remain in this warehouse.', greatest(v_on_hand - v_assigned, 0) using errcode = '23514';
  end if;
  insert into public.inventory_bin_levels (organization_id, product_id, warehouse_id, bin_id, quantity)
  values (p_organization_id, p_product_id, v_warehouse_id, p_bin_id, p_quantity)
  on conflict (bin_id, product_id) do update set quantity = excluded.quantity, updated_at = now();
end;
$$;

revoke execute on function public.create_warehouse_bin(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.create_warehouse_bin(uuid, uuid, text, text, text) to authenticated;
revoke execute on function public.set_inventory_bin_quantity(uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.set_inventory_bin_quantity(uuid, uuid, uuid, integer) to authenticated;
