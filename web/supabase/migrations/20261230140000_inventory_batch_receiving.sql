-- Store receipt lot data separately from aggregate warehouse stock. This keeps
-- a durable receiving trace without presenting receipt quantities as current
-- lot balances before batch-aware issuing is implemented.
insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'batch_lot_tracking', 'Batch and lot traceability', 'Record supplier batch numbers and quantities during stock receiving.', false, 50),
  ('inventory_management', 'expiry_tracking', 'Expiry and best-before dates', 'Record expiry dates on received batches and review dated stock.', false, 60)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;

create table if not exists public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  batch_number text not null,
  expiry_date date,
  quantity_received integer not null check (quantity_received > 0),
  supplier_id uuid references public.suppliers (id) on delete set null,
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  received_at timestamptz not null default now(),
  received_by uuid references auth.users (id) on delete set null,
  constraint inventory_batches_nonempty_number check (length(btrim(batch_number)) > 0)
);

create index if not exists inventory_batches_org_expiry_idx
  on public.inventory_batches (organization_id, expiry_date)
  where expiry_date is not null;
create index if not exists inventory_batches_product_received_idx
  on public.inventory_batches (organization_id, product_id, received_at desc);

alter table public.inventory_batches enable row level security;
revoke all on public.inventory_batches from anon, authenticated;
drop policy if exists "workspace members read inventory batches" on public.inventory_batches;
create policy "workspace members read inventory batches"
  on public.inventory_batches for select to authenticated
  using (
    public.is_org_active_member(organization_id)
    and public.has_org_modules(organization_id, array['inventory_management'])
    and (
      public.has_org_module_feature(organization_id, 'inventory_management', 'batch_lot_tracking')
      or public.has_org_module_feature(organization_id, 'inventory_management', 'expiry_tracking')
    )
  );
grant select on public.inventory_batches to authenticated;

create or replace function public.receive_purchase_stock_tracked(
  p_organization_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_supplier_id uuid,
  p_batch_number text,
  p_expiry_date date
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
  v_tracks_batch boolean := public.has_org_module_feature(p_organization_id, 'inventory_management', 'batch_lot_tracking');
  v_tracks_expiry boolean := public.has_org_module_feature(p_organization_id, 'inventory_management', 'expiry_tracking');
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['purchasing']) then
    raise exception 'You do not have permission to receive purchases.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Enter a valid quantity and unit cost.' using errcode = '22023';
  end if;
  if v_tracks_batch and nullif(btrim(p_batch_number), '') is null then
    raise exception 'Batch or lot number is required.' using errcode = '22023';
  end if;
  if v_tracks_expiry and p_expiry_date is null then
    raise exception 'Expiry or best-before date is required.' using errcode = '22023';
  end if;
  if not v_tracks_batch and p_batch_number is not null then
    raise exception 'Batch tracking is not enabled for this workspace.' using errcode = '42501';
  end if;
  if not v_tracks_expiry and p_expiry_date is not null then
    raise exception 'Expiry tracking is not enabled for this workspace.' using errcode = '42501';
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

  if v_tracks_batch or v_tracks_expiry then
    insert into public.inventory_batches (
      organization_id, product_id, warehouse_id, batch_number, expiry_date,
      quantity_received, supplier_id, purchase_order_id, received_by
    ) values (
      p_organization_id, p_product_id, p_warehouse_id,
      coalesce(nullif(btrim(p_batch_number), ''), 'UNSPECIFIED'), p_expiry_date,
      p_quantity, p_supplier_id, v_po_id, auth.uid()
    );
  end if;

  if v_total > 0 then
    insert into public.transactions (organization_id, type, category, description, amount, reference, user_id)
    values (p_organization_id, 'expense', 'Inventory Restock', 'Received ' || p_quantity || ' units (' || v_po_number || ')', v_total, v_po_number, auth.uid());
  end if;
  return v_po_number;
end;
$$;

revoke execute on function public.receive_purchase_stock_tracked(uuid, uuid, uuid, integer, numeric, uuid, text, date) from public, anon;
grant execute on function public.receive_purchase_stock_tracked(uuid, uuid, uuid, integer, numeric, uuid, text, date) to authenticated;
