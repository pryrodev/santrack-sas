-- Apply many stock changes under one transaction and lock each product before
-- reading its levels. This makes quantities and movement history agree even
-- when sales, receiving, or stocktake requests arrive at the same time.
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
    ) then
      raise exception 'The required business module is not enabled.' using errcode = '42501';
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

-- Stock changes now go through the checked transaction above. Keep reads
-- available to enabled modules while removing direct table writes.
drop policy if exists "module insert" on public.inventory_levels;
drop policy if exists "module update" on public.inventory_levels;
drop policy if exists "module delete" on public.inventory_levels;
drop policy if exists "module insert" on public.stock_movements;
drop policy if exists "module update" on public.stock_movements;
drop policy if exists "module delete" on public.stock_movements;

revoke execute on function public.apply_inventory_operations(uuid, jsonb) from public, anon;
grant execute on function public.apply_inventory_operations(uuid, jsonb) to authenticated;
