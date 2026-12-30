insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'serial_tracking', 'Serial number tracking', 'Register individual units and record their in-stock, sold, return, damage, and hold status.', false, 140)
on conflict (module_key, feature_key) do update
set name = excluded.name, description = excluded.description,
    default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

create table if not exists public.inventory_serials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  serial_number text not null,
  status text not null default 'in_stock' check (status in ('in_stock', 'sold', 'returned', 'damaged', 'quarantined')),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_serials_org_serial_unique unique (organization_id, serial_number)
);
create index if not exists inventory_serials_product_status_idx on public.inventory_serials (organization_id, product_id, status);
create unique index if not exists inventory_serials_org_serial_normalized_unique on public.inventory_serials (organization_id, upper(btrim(serial_number)));

alter table public.inventory_serials enable row level security;
revoke all on public.inventory_serials from anon, authenticated;
drop policy if exists "workspace members read inventory serials" on public.inventory_serials;
create policy "workspace members read inventory serials" on public.inventory_serials for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'serial_tracking'));
grant select on public.inventory_serials to authenticated;

create or replace function public.register_inventory_serials(
  p_organization_id uuid, p_product_id uuid, p_warehouse_id uuid, p_serial_numbers text[], p_notes text default null
)
returns integer language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_name text; v_on_hand integer; v_tracked integer; v_count integer := 0;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'serial_tracking') then
    raise exception 'You do not have permission to register serial numbers.' using errcode = '42501';
  end if;
  if p_serial_numbers is null or cardinality(p_serial_numbers) = 0 or cardinality(p_serial_numbers) > 1000 then
    raise exception 'Enter between 1 and 1000 serial numbers.' using errcode = '22023';
  end if;
  if exists (select upper(btrim(serial.value)) from unnest(p_serial_numbers) as serial(value) group by upper(btrim(serial.value)) having count(*) > 1)
    or exists (select 1 from unnest(p_serial_numbers) as serial(value) where nullif(btrim(serial.value), '') is null) then
    raise exception 'Serial numbers must be nonempty and unique.' using errcode = '22023';
  end if;
  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  perform 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id for key share;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;
  select quantity into v_on_hand from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id for update;
  v_on_hand := coalesce(v_on_hand, 0);
  select count(*) into v_tracked from public.inventory_serials
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id and status in ('in_stock', 'returned');
  select count(*) into v_count from unnest(p_serial_numbers);
  if v_tracked + v_count > v_on_hand then
    raise exception 'Only % untracked units are available at this warehouse.', greatest(v_on_hand - v_tracked, 0) using errcode = '23514';
  end if;
  insert into public.inventory_serials (organization_id, product_id, warehouse_id, serial_number, notes, created_by)
  select p_organization_id, p_product_id, p_warehouse_id, btrim(value), nullif(btrim(p_notes), ''), auth.uid()
  from unnest(p_serial_numbers) as serial(value);
  return v_count;
end;
$$;

create or replace function public.set_inventory_serial_status(
  p_organization_id uuid, p_serial_id uuid, p_status text, p_notes text default null
)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_serial public.inventory_serials%rowtype; v_old integer; v_delta integer := 0;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'serial_tracking') then
    raise exception 'You do not have permission to update serial tracking.' using errcode = '42501';
  end if;
  if p_status not in ('in_stock', 'sold', 'returned', 'damaged', 'quarantined') then raise exception 'Invalid serial status.' using errcode = '22023'; end if;
  select * into v_serial from public.inventory_serials where id = p_serial_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Serial number not found.' using errcode = 'P0002'; end if;
  if v_serial.status in ('in_stock', 'returned') and p_status in ('sold', 'damaged', 'quarantined') then v_delta := -1; end if;
  if v_serial.status in ('sold', 'damaged', 'quarantined') and p_status in ('in_stock', 'returned') then v_delta := 1; end if;
  if v_delta <> 0 then
    select quantity into v_old from public.inventory_levels
    where organization_id = p_organization_id and product_id = v_serial.product_id and warehouse_id = v_serial.warehouse_id for update;
    if v_delta < 0 and (not found or v_old < 1) then raise exception 'No on-hand unit remains for this serial.' using errcode = '23514'; end if;
    if found then
      update public.inventory_levels set quantity = v_old + v_delta, updated_at = now()
      where organization_id = p_organization_id and product_id = v_serial.product_id and warehouse_id = v_serial.warehouse_id;
    else
      insert into public.inventory_levels (organization_id, product_id, warehouse_id, quantity)
      values (p_organization_id, v_serial.product_id, v_serial.warehouse_id, 1);
    end if;
    insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
    values (p_organization_id, v_serial.product_id, v_serial.warehouse_id, 'adjustment', v_delta,
      'Serial ' || v_serial.serial_number || ' marked ' || p_status, auth.uid());
  end if;
  update public.inventory_serials set status = p_status, notes = coalesce(nullif(btrim(p_notes), ''), notes), updated_at = now()
  where id = p_serial_id;
end;
$$;

revoke execute on function public.register_inventory_serials(uuid, uuid, uuid, text[], text) from public, anon;
grant execute on function public.register_inventory_serials(uuid, uuid, uuid, text[], text) to authenticated;
revoke execute on function public.set_inventory_serial_status(uuid, uuid, text, text) from public, anon;
grant execute on function public.set_inventory_serial_status(uuid, uuid, text, text) to authenticated;
