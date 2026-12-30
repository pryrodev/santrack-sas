-- Add current balances to receipt lots so sales, returns, damage and transfers
-- can consume traceable quantities rather than leaving receipt-only records.
alter table public.inventory_batches
  add column if not exists remaining_quantity integer not null default 0;
update public.inventory_batches set remaining_quantity = quantity_received where remaining_quantity = 0;
alter table public.inventory_batches
  add constraint inventory_batches_remaining_range
  check (remaining_quantity >= 0 and remaining_quantity <= quantity_received);
alter table public.inventory_quality_holds add column if not exists purchase_order_id uuid references public.purchase_orders (id) on delete set null;
alter table public.inventory_quality_holds add column if not exists batch_id uuid references public.inventory_batches (id) on delete set null;
alter table public.inventory_quality_holds add column if not exists serial_ids uuid[] not null default '{}';

create table if not exists public.inventory_cost_layers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  source_movement_id uuid references public.stock_movements (id) on delete set null,
  quantity_received integer not null check (quantity_received > 0),
  quantity_remaining integer not null check (quantity_remaining >= 0 and quantity_remaining <= quantity_received),
  unit_cost numeric(12,4) not null check (unit_cost >= 0),
  created_at timestamptz not null default now()
);
create index if not exists inventory_cost_layers_fifo_idx
  on public.inventory_cost_layers (organization_id, product_id, warehouse_id, created_at, id)
  where quantity_remaining > 0;
alter table public.inventory_cost_layers enable row level security;
revoke all on public.inventory_cost_layers from anon, authenticated;
drop policy if exists "workspace members read inventory cost layers" on public.inventory_cost_layers;
create policy "workspace members read inventory cost layers" on public.inventory_cost_layers for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'inventory_valuation'));
grant select on public.inventory_cost_layers to authenticated;

-- Seed an opening layer for stock that predates cost-layer tracking.
insert into public.inventory_cost_layers
  (organization_id, product_id, warehouse_id, quantity_received, quantity_remaining, unit_cost)
select level.organization_id, level.product_id, level.warehouse_id, level.quantity, level.quantity, product.cost_price
from public.inventory_levels level
join public.products product on product.id = level.product_id and product.organization_id = level.organization_id
where level.quantity > 0
  and not exists (select 1 from public.inventory_cost_layers layer
    where layer.organization_id = level.organization_id and layer.product_id = level.product_id
      and layer.warehouse_id = level.warehouse_id);

-- Sales cannot reduce total on-hand below active reservations, even when stock
-- is split across multiple warehouses. Mark a reservation fulfilled/released
-- before its reserved units are checked out.
create or replace function public.guard_reserved_inventory_balance()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_other_on_hand bigint; v_reserved bigint;
begin
  if new.quantity < old.quantity
    and public.has_org_module_feature(new.organization_id, 'inventory_management', 'stock_reservations') then
    select coalesce(sum(quantity), 0) into v_other_on_hand
    from public.inventory_levels
    where organization_id = new.organization_id and product_id = new.product_id and id <> new.id;
    select coalesce(sum(quantity), 0) into v_reserved
    from public.inventory_reservations
    where organization_id = new.organization_id and product_id = new.product_id and status = 'active'
      and (expires_at is null or expires_at > now());
    if v_other_on_hand + new.quantity < v_reserved then
      raise exception 'Stock is reserved. Release or fulfill reservations before using those units.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_levels_reservation_guard on public.inventory_levels;
create trigger inventory_levels_reservation_guard
before update of quantity on public.inventory_levels
for each row execute function public.guard_reserved_inventory_balance();

-- Parent product quantity remains authoritative. When stock leaves a warehouse,
-- trim variant and bin breakdowns so their totals cannot exceed on-hand stock.
create or replace function public.sync_inventory_breakdowns()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_excess integer; v_row record; v_take integer;
begin
  if new.quantity >= old.quantity then return new; end if;
  v_excess := greatest(0, (select coalesce(sum(quantity), 0) from public.inventory_bin_levels
    where organization_id = new.organization_id and product_id = new.product_id and warehouse_id = new.warehouse_id) - new.quantity);
  for v_row in select id, quantity from public.inventory_bin_levels
    where organization_id = new.organization_id and product_id = new.product_id and warehouse_id = new.warehouse_id and quantity > 0
    order by updated_at desc, id desc for update
  loop
    exit when v_excess <= 0;
    v_take := least(v_row.quantity, v_excess);
    update public.inventory_bin_levels set quantity = quantity - v_take, updated_at = now() where id = v_row.id;
    v_excess := v_excess - v_take;
  end loop;
  v_excess := greatest(0, (select coalesce(sum(stock.quantity), 0)
    from public.product_variant_stock stock join public.product_variants variant on variant.id = stock.variant_id
    where stock.organization_id = new.organization_id and variant.product_id = new.product_id and stock.warehouse_id = new.warehouse_id) - new.quantity);
  for v_row in select stock.id, stock.quantity from public.product_variant_stock stock
    join public.product_variants variant on variant.id = stock.variant_id
    where stock.organization_id = new.organization_id and variant.product_id = new.product_id
      and stock.warehouse_id = new.warehouse_id and stock.quantity > 0
    order by stock.updated_at desc, stock.id desc for update of stock
  loop
    exit when v_excess <= 0;
    v_take := least(v_row.quantity, v_excess);
    update public.product_variant_stock set quantity = quantity - v_take, updated_at = now() where id = v_row.id;
    v_excess := v_excess - v_take;
  end loop;
  return new;
end;
$$;
drop trigger if exists inventory_levels_sync_breakdowns on public.inventory_levels;
create trigger inventory_levels_sync_breakdowns after update of quantity on public.inventory_levels
for each row when (new.quantity < old.quantity) execute function public.sync_inventory_breakdowns();

-- Consume dated lots FEFO and cost layers FIFO whenever a stock movement leaves
-- inventory. Sale and return movements update registered serial lifecycle state.
create or replace function public.apply_inventory_movement_details()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_remaining integer := abs(new.quantity);
  v_row record;
  v_take integer;
  v_unit_cost numeric(12,4);
  v_po_id uuid;
begin
  if new.type = 'receiving' and new.quantity > 0 then
    select id into v_po_id from public.purchase_orders
    where organization_id = new.organization_id and po_number = new.reference limit 1;
    select unit_cost into v_unit_cost from public.purchase_order_items
    where purchase_order_id = v_po_id and product_id = new.product_id limit 1;
    if v_unit_cost is null then
      select cost_price into v_unit_cost from public.products where id = new.product_id and organization_id = new.organization_id;
    end if;
    insert into public.inventory_cost_layers
      (organization_id, product_id, warehouse_id, source_movement_id, quantity_received, quantity_remaining, unit_cost)
    values (new.organization_id, new.product_id, new.warehouse_id, new.id, new.quantity, new.quantity, coalesce(v_unit_cost, 0));
  elsif new.type in ('return', 'adjustment') and new.quantity > 0 then
    select cost_price into v_unit_cost from public.products where id = new.product_id and organization_id = new.organization_id;
    insert into public.inventory_cost_layers
      (organization_id, product_id, warehouse_id, source_movement_id, quantity_received, quantity_remaining, unit_cost)
    values (new.organization_id, new.product_id, new.warehouse_id, new.id, new.quantity, new.quantity, coalesce(v_unit_cost, 0));
    if not (new.type = 'adjustment' and new.reference like 'Quality release:%') and (
       (new.type = 'return' and (public.has_org_module_feature(new.organization_id, 'inventory_management', 'batch_lot_tracking')
          or public.has_org_module_feature(new.organization_id, 'inventory_management', 'expiry_tracking')))
      or (new.type = 'adjustment' and (public.has_org_module_feature(new.organization_id, 'inventory_management', 'batch_lot_tracking')
          or public.has_org_module_feature(new.organization_id, 'inventory_management', 'expiry_tracking')))) then
      insert into public.inventory_batches
        (organization_id, product_id, warehouse_id, batch_number, quantity_received, remaining_quantity, received_by)
      values (new.organization_id, new.product_id, new.warehouse_id,
        case when new.type = 'return' then 'RETURN-' else 'ADJUST-' end || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
        new.quantity, new.quantity, new.user_id);
    end if;
  end if;

  if new.quantity < 0 and new.type <> 'transfer' then
    if not (new.type = 'adjustment' and new.reference like 'Quality hold:%')
      and (public.has_org_module_feature(new.organization_id, 'inventory_management', 'batch_lot_tracking')
      or public.has_org_module_feature(new.organization_id, 'inventory_management', 'expiry_tracking'))
    then
      for v_row in select id, remaining_quantity from public.inventory_batches
        where organization_id = new.organization_id and product_id = new.product_id
          and warehouse_id = new.warehouse_id and remaining_quantity > 0
        order by expiry_date asc nulls last, received_at asc, id
        for update
      loop
        exit when v_remaining <= 0;
        v_take := least(v_remaining, v_row.remaining_quantity);
        update public.inventory_batches set remaining_quantity = remaining_quantity - v_take where id = v_row.id;
        v_remaining := v_remaining - v_take;
      end loop;
    end if;
    v_remaining := abs(new.quantity);
    for v_row in select id, quantity_remaining from public.inventory_cost_layers
      where organization_id = new.organization_id and product_id = new.product_id
        and warehouse_id = new.warehouse_id and quantity_remaining > 0
      order by created_at, id for update
    loop
      exit when v_remaining <= 0;
      v_take := least(v_remaining, v_row.quantity_remaining);
      update public.inventory_cost_layers set quantity_remaining = quantity_remaining - v_take where id = v_row.id;
      v_remaining := v_remaining - v_take;
    end loop;
    if new.type = 'sale' and public.has_org_module_feature(new.organization_id, 'inventory_management', 'serial_tracking') then
      update public.inventory_serials serial set status = 'sold', updated_at = now()
      where serial.id in (
        select id from public.inventory_serials
        where organization_id = new.organization_id and product_id = new.product_id
          and warehouse_id = new.warehouse_id and status in ('in_stock', 'returned')
        order by created_at, id limit abs(new.quantity)
      );
    end if;
  elsif new.type = 'return' and new.quantity > 0
    and public.has_org_module_feature(new.organization_id, 'inventory_management', 'serial_tracking') then
    update public.inventory_serials serial set status = 'returned', updated_at = now()
    where serial.id in (
      select id from public.inventory_serials
      where organization_id = new.organization_id and product_id = new.product_id
        and warehouse_id = new.warehouse_id and status = 'sold' order by updated_at, id limit new.quantity
    );
  end if;
  return new;
end;
$$;
drop trigger if exists stock_movements_apply_inventory_details on public.stock_movements;
create trigger stock_movements_apply_inventory_details after insert on public.stock_movements
for each row execute function public.apply_inventory_movement_details();

create table if not exists public.inventory_transfer_detail_runs (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  transfer_reference text not null,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id, transfer_reference, product_id)
);
revoke all on public.inventory_transfer_detail_runs from anon, authenticated;

create or replace function public.apply_inventory_transfer_details()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_ref text;
  v_source record;
  v_destination record;
  v_layer record;
  v_batch record;
  v_remaining integer;
  v_take integer;
begin
  if new.type <> 'transfer' or new.reference is null then return new; end if;
  v_ref := regexp_replace(new.reference, '\s+\((out|in)\)$', '', 'i');
  select id, warehouse_id, abs(quantity) as quantity into v_source
  from public.stock_movements
  where organization_id = new.organization_id and product_id = new.product_id and type = 'transfer'
    and quantity < 0 and regexp_replace(reference, '\s+\((out|in)\)$', '', 'i') = v_ref
  order by created_at desc limit 1;
  select id, warehouse_id, quantity into v_destination
  from public.stock_movements
  where organization_id = new.organization_id and product_id = new.product_id and type = 'transfer'
    and quantity > 0 and regexp_replace(reference, '\s+\((out|in)\)$', '', 'i') = v_ref
  order by created_at desc limit 1;
  if v_source.id is null or v_destination.id is null then return new; end if;
  insert into public.inventory_transfer_detail_runs (organization_id, transfer_reference, product_id)
  values (new.organization_id, v_ref, new.product_id) on conflict do nothing;
  if not found then return new; end if;

  v_remaining := least(v_source.quantity, v_destination.quantity);
  for v_layer in select id, quantity_remaining, unit_cost from public.inventory_cost_layers
    where organization_id = new.organization_id and product_id = new.product_id and warehouse_id = v_source.warehouse_id
      and quantity_remaining > 0 order by created_at, id for update
  loop
    exit when v_remaining <= 0;
    v_take := least(v_remaining, v_layer.quantity_remaining);
    update public.inventory_cost_layers set quantity_remaining = quantity_remaining - v_take where id = v_layer.id;
    insert into public.inventory_cost_layers
      (organization_id, product_id, warehouse_id, source_movement_id, quantity_received, quantity_remaining, unit_cost)
    values (new.organization_id, new.product_id, v_destination.warehouse_id, v_destination.id, v_take, v_take, v_layer.unit_cost);
    v_remaining := v_remaining - v_take;
  end loop;

  if public.has_org_module_feature(new.organization_id, 'inventory_management', 'batch_lot_tracking')
    or public.has_org_module_feature(new.organization_id, 'inventory_management', 'expiry_tracking') then
    v_remaining := least(v_source.quantity, v_destination.quantity);
    for v_batch in select id, batch_number, expiry_date, supplier_id, remaining_quantity from public.inventory_batches
      where organization_id = new.organization_id and product_id = new.product_id
        and warehouse_id = v_source.warehouse_id and remaining_quantity > 0
      order by expiry_date asc nulls last, received_at, id for update
    loop
      exit when v_remaining <= 0;
      v_take := least(v_remaining, v_batch.remaining_quantity);
      update public.inventory_batches set remaining_quantity = remaining_quantity - v_take where id = v_batch.id;
      insert into public.inventory_batches
        (organization_id, product_id, warehouse_id, batch_number, expiry_date, quantity_received, remaining_quantity, supplier_id, received_by)
      values
        (new.organization_id, new.product_id, v_destination.warehouse_id, v_batch.batch_number, v_batch.expiry_date,
         v_take, v_take, v_batch.supplier_id, auth.uid());
      v_remaining := v_remaining - v_take;
    end loop;
  end if;

  if public.has_org_module_feature(new.organization_id, 'inventory_management', 'serial_tracking') then
    update public.inventory_serials set warehouse_id = v_destination.warehouse_id, updated_at = now()
    where id in (
      select id from public.inventory_serials
      where organization_id = new.organization_id and product_id = new.product_id
        and warehouse_id = v_source.warehouse_id and status in ('in_stock', 'returned')
      order by created_at, id limit least(v_source.quantity, v_destination.quantity)
    );
  end if;
  return new;
end;
$$;
drop trigger if exists stock_movements_apply_transfer_details on public.stock_movements;
create trigger stock_movements_apply_transfer_details after insert on public.stock_movements
for each row when (new.type = 'transfer') execute function public.apply_inventory_transfer_details();

-- One atomic receiving entry point keeps quality inspection with its purchase.
create or replace function public.receive_purchase_stock_integrated(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_supplier_id uuid,
  p_batch_number text,
  p_expiry_date date,
  p_quality_hold boolean default false
)
returns text language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_po_number text; v_po_id uuid; v_batch_id uuid; v_hold_id uuid;
begin
  if p_quality_hold and not public.has_org_module_feature(p_organization_id, 'inventory_management', 'quality_control') then
    raise exception 'Quality control is not enabled for this workspace.' using errcode = '42501';
  end if;
  if public.has_org_module_feature(p_organization_id, 'inventory_management', 'batch_lot_tracking')
    or public.has_org_module_feature(p_organization_id, 'inventory_management', 'expiry_tracking') then
    v_po_number := public.receive_purchase_stock_tracked(
      p_organization_id, p_product_id, p_warehouse_id, p_quantity, p_unit_cost, p_supplier_id, p_batch_number, p_expiry_date
    );
  else
    v_po_number := public.receive_purchase_stock(p_organization_id, p_product_id, p_warehouse_id, p_quantity, p_unit_cost, p_supplier_id);
  end if;
  select id into v_po_id from public.purchase_orders where organization_id = p_organization_id and po_number = v_po_number;
  -- New columns default to zero for holds and adjustments. A normal receipt
  -- starts with the full received quantity available in its lot.
  update public.inventory_batches
  set remaining_quantity = quantity_received
  where organization_id = p_organization_id and purchase_order_id = v_po_id
    and product_id = p_product_id and warehouse_id = p_warehouse_id;
  if p_quality_hold then
    v_hold_id := public.place_inventory_quality_hold(p_organization_id, p_product_id, p_warehouse_id, p_quantity, 'Receiving inspection hold');
    update public.inventory_quality_holds set purchase_order_id = v_po_id where id = v_hold_id;
    select id into v_batch_id from public.inventory_batches where purchase_order_id = v_po_id and organization_id = p_organization_id limit 1;
    if v_batch_id is null then
      insert into public.inventory_batches (organization_id, product_id, warehouse_id, batch_number, quantity_received,
        remaining_quantity, supplier_id, purchase_order_id, received_by)
      values (p_organization_id, p_product_id, p_warehouse_id, 'QC-' || v_po_number, p_quantity, 0, p_supplier_id, v_po_id, auth.uid())
      returning id into v_batch_id;
    else
      update public.inventory_batches set remaining_quantity = 0 where id = v_batch_id;
    end if;
    update public.inventory_quality_holds set batch_id = v_batch_id where id = v_hold_id;
  end if;
  return v_po_number;
end;
$$;

revoke execute on function public.receive_purchase_stock_integrated(uuid, uuid, uuid, integer, numeric, uuid, text, date, boolean) from public, anon;
grant execute on function public.receive_purchase_stock_integrated(uuid, uuid, uuid, integer, numeric, uuid, text, date, boolean) to authenticated;

create or replace function public.resolve_inventory_quality_hold(
  p_organization_id uuid, p_hold_id uuid, p_status text
)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_hold public.inventory_quality_holds%rowtype; v_old integer;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'quality_control') then
    raise exception 'You do not have permission to resolve quality holds.' using errcode = '42501';
  end if;
  if p_status not in ('released', 'discarded') then raise exception 'Choose release or discard.' using errcode = '22023'; end if;
  select * into v_hold from public.inventory_quality_holds
  where id = p_hold_id and organization_id = p_organization_id and status = 'held' for update;
  if not found then raise exception 'Open quality hold not found.' using errcode = 'P0002'; end if;
  if p_status = 'released' then
    select quantity into v_old from public.inventory_levels
    where organization_id = p_organization_id and product_id = v_hold.product_id and warehouse_id = v_hold.warehouse_id for update;
    if found then
      update public.inventory_levels set quantity = v_old + v_hold.quantity, updated_at = now()
      where organization_id = p_organization_id and product_id = v_hold.product_id and warehouse_id = v_hold.warehouse_id;
    else
      insert into public.inventory_levels (organization_id, product_id, warehouse_id, quantity)
      values (p_organization_id, v_hold.product_id, v_hold.warehouse_id, v_hold.quantity);
    end if;
    if v_hold.batch_id is not null then
      update public.inventory_batches set remaining_quantity = least(quantity_received, remaining_quantity + v_hold.quantity)
      where id = v_hold.batch_id;
    end if;
    insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
    values (p_organization_id, v_hold.product_id, v_hold.warehouse_id, 'adjustment', v_hold.quantity, 'Quality release: ' || v_hold.reason, auth.uid());
  end if;
  if p_status = 'released' then
    update public.inventory_serials set status = 'in_stock', updated_at = now()
    where id = any(v_hold.serial_ids) and organization_id = p_organization_id and status = 'quarantined';
  elsif p_status = 'discarded' then
    update public.inventory_serials set status = 'damaged', updated_at = now()
    where id = any(v_hold.serial_ids) and organization_id = p_organization_id and status = 'quarantined';
  end if;
  update public.inventory_quality_holds set status = p_status, resolved_by = auth.uid(), resolved_at = now() where id = v_hold.id;
end;
$$;
revoke execute on function public.resolve_inventory_quality_hold(uuid, uuid, text) from public, anon;
grant execute on function public.resolve_inventory_quality_hold(uuid, uuid, text) to authenticated;

create or replace function public.receive_purchase_stock_integrated(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_supplier_id uuid,
  p_batch_number text,
  p_expiry_date date,
  p_quality_hold boolean,
  p_serial_numbers text[]
)
returns text language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_po_number text;
  v_po_id uuid;
  v_hold_id uuid;
  v_serial_ids uuid[];
begin
  if coalesce(cardinality(p_serial_numbers), 0) > 1000 then
    raise exception 'Enter no more than 1000 serial numbers per receipt.' using errcode = '22023';
  end if;
  if public.has_org_module_feature(p_organization_id, 'inventory_management', 'serial_tracking') then
    if p_serial_numbers is null or cardinality(p_serial_numbers) <> p_quantity then
      raise exception 'Enter exactly one serial number for each received unit.' using errcode = '22023';
    end if;
  elsif coalesce(cardinality(p_serial_numbers), 0) > 0 then
    raise exception 'Serial tracking is not enabled for this workspace.' using errcode = '42501';
  end if;
  v_po_number := public.receive_purchase_stock_integrated(
    p_organization_id, p_product_id, p_warehouse_id, p_quantity, p_unit_cost,
    p_supplier_id, p_batch_number, p_expiry_date, p_quality_hold
  );
  if public.has_org_module_feature(p_organization_id, 'inventory_management', 'serial_tracking') then
    select id into v_po_id from public.purchase_orders where organization_id = p_organization_id and po_number = v_po_number;
    if p_quality_hold then
      select id into v_hold_id from public.inventory_quality_holds where organization_id = p_organization_id and purchase_order_id = v_po_id and status = 'held' order by created_at desc limit 1;
      if v_hold_id is null then raise exception 'Receiving quality hold was not created.' using errcode = 'P0002'; end if;
      insert into public.inventory_serials (organization_id, product_id, warehouse_id, serial_number, status, created_by)
      select p_organization_id, p_product_id, p_warehouse_id, btrim(serial.value), 'quarantined', auth.uid()
      from unnest(p_serial_numbers) as serial(value);
      select array_agg(id) into v_serial_ids from public.inventory_serials
      where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id
        and created_by = auth.uid() and created_at >= now() - interval '2 seconds'
        and serial_number = any(p_serial_numbers);
      update public.inventory_quality_holds set serial_ids = v_serial_ids where id = v_hold_id;
    else
      perform public.register_inventory_serials(p_organization_id, p_product_id, p_warehouse_id, p_serial_numbers, null);
    end if;
  end if;
  return v_po_number;
end;
$$;
revoke execute on function public.receive_purchase_stock_integrated(uuid, uuid, uuid, integer, numeric, uuid, text, date, boolean, text[]) from public, anon;
grant execute on function public.receive_purchase_stock_integrated(uuid, uuid, uuid, integer, numeric, uuid, text, date, boolean, text[]) to authenticated;
