-- Make warehouse primary selection and purchase receiving atomic.
with ranked as (
  select id, row_number() over (partition by organization_id order by created_at, id) as position
  from public.warehouses
  where is_primary
)
update public.warehouses w
set is_primary = false
from ranked r
where r.id = w.id and r.position > 1;

create unique index if not exists warehouses_one_primary_per_org
  on public.warehouses (organization_id)
  where is_primary;

create or replace function public.create_warehouse(
  p_organization_id uuid,
  p_name text,
  p_location text default null,
  p_is_primary boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['inventory_management']) then
    raise exception 'You do not have permission to manage warehouses.' using errcode = '42501';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Location name is required.' using errcode = '22023';
  end if;

  -- Serialize primary changes for this organization. The partial unique index
  -- is a second line of defense for direct or concurrent inserts.
  perform 1 from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'Workspace not found.' using errcode = 'P0002'; end if;
  if p_is_primary then
    update public.warehouses set is_primary = false
    where organization_id = p_organization_id and is_primary;
  end if;
  insert into public.warehouses (organization_id, name, location, is_primary)
  values (p_organization_id, trim(p_name), nullif(trim(coalesce(p_location, '')), ''), coalesce(p_is_primary, false))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.receive_purchase_stock(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_supplier_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_po_id uuid;
  v_po_number text := 'PO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_total numeric(12,2);
  v_old integer;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['purchasing']) then
    raise exception 'You do not have permission to receive purchases.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Enter a valid quantity and unit cost.' using errcode = '22023';
  end if;

  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  perform 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id for key share;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;
  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers where id = p_supplier_id and organization_id = p_organization_id
  ) then raise exception 'Supplier not found.' using errcode = 'P0002'; end if;

  v_total := round(p_unit_cost * p_quantity, 2);
  insert into public.purchase_orders (organization_id, po_number, supplier_id, warehouse_id, status, total, user_id)
  values (p_organization_id, v_po_number, p_supplier_id, p_warehouse_id, 'received', v_total, auth.uid())
  returning id into v_po_id;
  insert into public.purchase_order_items (organization_id, purchase_order_id, product_id, quantity, unit_cost)
  values (p_organization_id, v_po_id, p_product_id, p_quantity, p_unit_cost);

  select quantity into v_old from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id
  for update;
  if found then
    update public.inventory_levels set quantity = v_old + p_quantity, updated_at = now()
    where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id;
  else
    insert into public.inventory_levels (organization_id, product_id, warehouse_id, quantity)
    values (p_organization_id, p_product_id, p_warehouse_id, p_quantity);
  end if;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
  values (p_organization_id, p_product_id, p_warehouse_id, 'receiving', p_quantity, v_po_number, auth.uid());

  if v_total > 0 then
    insert into public.transactions (organization_id, type, category, description, amount, reference, user_id)
    values (p_organization_id, 'expense', 'Inventory Restock', 'Received ' || p_quantity || ' units (' || v_po_number || ')', v_total, v_po_number, auth.uid());
  end if;
  return v_po_number;
end;
$$;

create or replace function public.delete_empty_warehouse(p_organization_id uuid, p_warehouse_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_on_hand bigint;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['inventory_management']) then
    raise exception 'You do not have permission to manage warehouses.' using errcode = '42501';
  end if;
  perform 1 from public.warehouses
  where id = p_warehouse_id and organization_id = p_organization_id
  for update;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;
  select coalesce(sum(quantity), 0) into v_on_hand
  from public.inventory_levels
  where organization_id = p_organization_id and warehouse_id = p_warehouse_id;
  if v_on_hand > 0 then
    raise exception 'This warehouse still holds % units of stock. Transfer or sell it first, then delete.', v_on_hand
      using errcode = '23514';
  end if;
  delete from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id;
end;
$$;

create or replace function public.record_sales_return(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_refund numeric default 0,
  p_reason text default 'Customer return'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text := 'RET-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_old integer;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['sales_management']) then
    raise exception 'You do not have permission to manage returns.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_refund is null or p_refund < 0 then
    raise exception 'Enter a valid return quantity and refund.' using errcode = '22023';
  end if;
  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  perform 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id for key share;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;

  select quantity into v_old from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id
  for update;
  if found then
    update public.inventory_levels set quantity = v_old + p_quantity, updated_at = now()
    where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id;
  else
    insert into public.inventory_levels (organization_id, product_id, warehouse_id, quantity)
    values (p_organization_id, p_product_id, p_warehouse_id, p_quantity);
  end if;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
  values (p_organization_id, p_product_id, p_warehouse_id, 'return', p_quantity,
    v_ref || ' — ' || coalesce(nullif(trim(p_reason), ''), 'Customer return'), auth.uid());
  if p_refund > 0 then
    insert into public.transactions (organization_id, type, category, description, amount, reference, user_id)
    values (p_organization_id, 'expense', 'Refunds', 'Return refund ' || v_ref,
      round(p_refund, 2), v_ref, auth.uid());
  end if;
end;
$$;

revoke execute on function public.create_warehouse(uuid, text, text, boolean) from public, anon;
grant execute on function public.create_warehouse(uuid, text, text, boolean) to authenticated;
revoke execute on function public.receive_purchase_stock(uuid, uuid, uuid, integer, numeric, uuid) from public, anon;
grant execute on function public.receive_purchase_stock(uuid, uuid, uuid, integer, numeric, uuid) to authenticated;
revoke execute on function public.delete_empty_warehouse(uuid, uuid) from public, anon;
grant execute on function public.delete_empty_warehouse(uuid, uuid) to authenticated;
revoke execute on function public.record_sales_return(uuid, uuid, uuid, integer, numeric, text) from public, anon;
grant execute on function public.record_sales_return(uuid, uuid, uuid, integer, numeric, text) to authenticated;
