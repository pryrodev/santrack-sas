insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'quality_control', 'Quality status and holds', 'Place stock on quality hold, then release or discard it after inspection.', false, 130)
on conflict (module_key, feature_key) do update
set name = excluded.name, description = excluded.description,
    default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

create table if not exists public.inventory_quality_holds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reason text not null,
  status text not null default 'held' check (status in ('held', 'released', 'discarded')),
  created_by uuid references auth.users (id) on delete set null,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists inventory_quality_holds_org_status_idx
  on public.inventory_quality_holds (organization_id, status, created_at desc);

alter table public.inventory_quality_holds enable row level security;
revoke all on public.inventory_quality_holds from anon, authenticated;
drop policy if exists "workspace members read quality holds" on public.inventory_quality_holds;
create policy "workspace members read quality holds" on public.inventory_quality_holds for select to authenticated
  using (public.is_org_active_member(organization_id) and public.has_org_module_feature(organization_id, 'inventory_management', 'quality_control'));
grant select on public.inventory_quality_holds to authenticated;

create or replace function public.place_inventory_quality_hold(
  p_organization_id uuid, p_product_id uuid, p_warehouse_id uuid, p_quantity integer, p_reason text
)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_old integer; v_id uuid; v_reason text := nullif(btrim(p_reason), '');
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'quality_control') then
    raise exception 'You do not have permission to place stock on quality hold.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or v_reason is null then raise exception 'Enter a quantity and inspection reason.' using errcode = '22023'; end if;
  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  perform 1 from public.warehouses where id = p_warehouse_id and organization_id = p_organization_id for key share;
  if not found then raise exception 'Warehouse not found.' using errcode = 'P0002'; end if;
  select quantity into v_old from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id for update;
  if not found or v_old < p_quantity then raise exception 'Not enough available stock to place on hold.' using errcode = '23514'; end if;
  update public.inventory_levels set quantity = v_old - p_quantity, updated_at = now()
  where organization_id = p_organization_id and product_id = p_product_id and warehouse_id = p_warehouse_id;
  insert into public.inventory_quality_holds (organization_id, product_id, warehouse_id, quantity, reason, created_by)
  values (p_organization_id, p_product_id, p_warehouse_id, p_quantity, v_reason, auth.uid()) returning id into v_id;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
  values (p_organization_id, p_product_id, p_warehouse_id, 'adjustment', -p_quantity, 'Quality hold: ' || v_reason, auth.uid());
  return v_id;
end;
$$;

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
    insert into public.stock_movements (organization_id, product_id, warehouse_id, type, quantity, reference, user_id)
    values (p_organization_id, v_hold.product_id, v_hold.warehouse_id, 'adjustment', v_hold.quantity, 'Quality release: ' || v_hold.reason, auth.uid());
  end if;
  update public.inventory_quality_holds set status = p_status, resolved_by = auth.uid(), resolved_at = now() where id = v_hold.id;
end;
$$;

revoke execute on function public.place_inventory_quality_hold(uuid, uuid, uuid, integer, text) from public, anon;
grant execute on function public.place_inventory_quality_hold(uuid, uuid, uuid, integer, text) to authenticated;
revoke execute on function public.resolve_inventory_quality_hold(uuid, uuid, text) from public, anon;
grant execute on function public.resolve_inventory_quality_hold(uuid, uuid, text) to authenticated;
