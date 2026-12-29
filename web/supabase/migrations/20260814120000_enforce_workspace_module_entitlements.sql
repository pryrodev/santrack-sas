-- Module entitlements are an authorization boundary at the database layer,
-- not only a navigation or middleware setting.
create or replace function public.has_org_modules(org uuid, module_keys text[])
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select public.is_org_active_member(org) and exists (
    select 1
    from public.organization_modules om
    where om.organization_id = org
      and om.enabled
      and om.module_key = any (module_keys)
  );
$$;

-- Catalog and stock are shared between Inventory Management and Sales
-- Management, since POS must still read products and adjust stock.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'categories', 'brands', 'units', 'products', 'warehouses',
    'inventory_levels', 'stock_movements'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'active member select', table_name);
    execute format(
      'create policy %I on public.%I for select using (public.has_org_modules(organization_id, array[''inventory_management'', ''sales_management'', ''purchasing'']))',
      'module select', table_name
    );
  end loop;
end $$;

-- Inventory mutations require the inventory entitlement, with POS actions
-- allowed to maintain inventory and record sale movements under Sales.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['categories', 'brands', 'units', 'products', 'warehouses'] loop
    execute format('drop policy if exists %I on public.%I', 'role insert', table_name);
    execute format('drop policy if exists %I on public.%I', 'role update', table_name);
    execute format('drop policy if exists %I on public.%I', 'role delete', table_name);
    execute format(
      'create policy %I on public.%I for insert with check (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''inventory_management'']))',
      'module insert', table_name
    );
    execute format(
      'create policy %I on public.%I for update using (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''inventory_management'']))',
      'module update', table_name
    );
    execute format(
      'create policy %I on public.%I for delete using (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''inventory_management'']))',
      'module delete', table_name
    );
  end loop;
end $$;

drop policy if exists "role insert" on public.inventory_levels;
drop policy if exists "role update" on public.inventory_levels;
drop policy if exists "role delete" on public.inventory_levels;
create policy "module insert" on public.inventory_levels for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    and public.has_org_modules(organization_id, array['inventory_management','purchasing'])
  );
create policy "module update" on public.inventory_levels for update
  using (
    (
      public.has_org_modules(organization_id, array['inventory_management','purchasing'])
      and public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    )
    or (
      public.has_org_modules(organization_id, array['sales_management'])
      and public.has_org_role(organization_id, array['owner','admin','manager','staff','cashier']::public.user_role[])
    )
  );
create policy "module delete" on public.inventory_levels for delete
  using (
    public.has_org_modules(organization_id, array['inventory_management'])
    and public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
  );

drop policy if exists "role insert" on public.stock_movements;
drop policy if exists "role update" on public.stock_movements;
drop policy if exists "role delete" on public.stock_movements;
create policy "module insert" on public.stock_movements for insert
  with check (
    (
      public.has_org_modules(organization_id, array['inventory_management','purchasing'])
      and public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    )
    or (
      public.has_org_modules(organization_id, array['sales_management'])
      and public.org_role(organization_id) in ('owner'::public.user_role, 'admin'::public.user_role, 'manager'::public.user_role, 'staff'::public.user_role, 'cashier'::public.user_role)
      and type = 'sale'::public.movement_type and quantity < 0
    )
  );
create policy "module update" on public.stock_movements for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));
create policy "module delete" on public.stock_movements for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));

-- Customers are available through their own domain and through Sales POS.
drop policy if exists "role insert" on public.customers;
drop policy if exists "role update" on public.customers;
drop policy if exists "role delete" on public.customers;
drop policy if exists "active member select" on public.customers;
create policy "module select" on public.customers for select
  using (public.has_org_modules(organization_id, array['customer_management','sales_management']));
create policy "module insert" on public.customers for insert
  with check (public.has_org_modules(organization_id, array['customer_management','sales_management']) and public.is_org_active_member(organization_id));
create policy "module update" on public.customers for update
  using (public.has_org_modules(organization_id, array['customer_management','sales_management']));
create policy "module delete" on public.customers for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['customer_management','sales_management']));

-- Sales order data belongs to the Sales Management module.
drop policy if exists "role select" on public.sales_orders;
drop policy if exists "role insert" on public.sales_orders;
drop policy if exists "role update" on public.sales_orders;
drop policy if exists "role delete" on public.sales_orders;
create policy "module select" on public.sales_orders for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));
create policy "module insert" on public.sales_orders for insert
  with check (
    public.has_org_modules(organization_id, array['sales_management'])
    and (
      public.has_org_role(organization_id, array['owner','admin','manager','cashier']::public.user_role[])
      or (
        public.is_org_active_member(organization_id)
        and public.org_role(organization_id) = 'staff'::public.user_role
        and status = 'processing'::public.sales_status
        and payment_method = 'credit'::public.payment_method
        and account_id is null
      )
    )
  );
create policy "module update" on public.sales_orders for update
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));
create policy "module delete" on public.sales_orders for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));

drop policy if exists "role select" on public.sales_order_items;
drop policy if exists "role insert" on public.sales_order_items;
drop policy if exists "role update" on public.sales_order_items;
drop policy if exists "role delete" on public.sales_order_items;
create policy "module select" on public.sales_order_items for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));
create policy "module insert" on public.sales_order_items for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','staff','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));
create policy "module update" on public.sales_order_items for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));
create policy "module delete" on public.sales_order_items for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['sales_management']));

-- Purchasing tables are kept within the purchasing entitlement.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['suppliers', 'purchase_orders', 'purchase_order_items', 'shipments'] loop
    execute format('drop policy if exists %I on public.%I', 'role select', table_name);
    execute format('drop policy if exists %I on public.%I', 'role insert', table_name);
    execute format('drop policy if exists %I on public.%I', 'role update', table_name);
    execute format('drop policy if exists %I on public.%I', 'role delete', table_name);
    execute format('drop policy if exists %I on public.%I', 'shipments - managers read', table_name);
    execute format('drop policy if exists %I on public.%I', 'shipments - managers insert', table_name);
    execute format('drop policy if exists %I on public.%I', 'shipments - managers update', table_name);
    execute format('drop policy if exists %I on public.%I', 'shipments - managers delete', table_name);
    execute format(
      'create policy %I on public.%I for select using (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''purchasing'']))',
      'module select', table_name
    );
    execute format(
      'create policy %I on public.%I for insert with check (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''purchasing'']))',
      'module insert', table_name
    );
    execute format(
      'create policy %I on public.%I for update using (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''purchasing'']))',
      'module update', table_name
    );
    execute format(
      'create policy %I on public.%I for delete using (public.has_org_role(organization_id, array[''owner'',''admin'',''manager'']::public.user_role[]) and public.has_org_modules(organization_id, array[''purchasing'']))',
      'module delete', table_name
    );
  end loop;
end $$;

-- Finance records may be created by enabled operational workflows; only
-- finance roles can edit or remove existing transaction rows.
drop policy if exists "role select" on public.transactions;
drop policy if exists "role insert" on public.transactions;
drop policy if exists "role update" on public.transactions;
drop policy if exists "role delete" on public.transactions;
create policy "module select" on public.transactions for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management','purchasing']));
create policy "module insert" on public.transactions for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management','purchasing']));
create policy "module update" on public.transactions for update
  using (public.has_org_role(organization_id, array['owner','admin','accountant']::public.user_role[]) and public.has_org_modules(organization_id, array['finance']));
create policy "module delete" on public.transactions for delete
  using (public.has_org_role(organization_id, array['owner','admin','accountant']::public.user_role[]) and public.has_org_modules(organization_id, array['finance']));

-- Payment accounts are part of Finance and are also required by enabled POS.
drop policy if exists "payment_accounts - settlement roles read" on public.payment_accounts;
drop policy if exists "payment_accounts - managers insert" on public.payment_accounts;
drop policy if exists "payment_accounts - managers update" on public.payment_accounts;
drop policy if exists "payment_accounts - managers delete" on public.payment_accounts;
create policy "payment accounts module read" on public.payment_accounts for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management']));
create policy "payment accounts module insert" on public.payment_accounts for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management']));
create policy "payment accounts module update" on public.payment_accounts for update
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management']));
create policy "payment accounts module delete" on public.payment_accounts for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]) and public.has_org_modules(organization_id, array['finance','sales_management']));

-- Bundles require inventory; timesheets require workforce.
drop policy if exists "bundles - active member read" on public.product_bundles;
drop policy if exists "bundles - managers insert" on public.product_bundles;
drop policy if exists "bundles - managers update" on public.product_bundles;
drop policy if exists "bundles - managers delete" on public.product_bundles;
create policy "bundles module select" on public.product_bundles for select
  using (public.has_org_modules(organization_id, array['inventory_management','sales_management']));
create policy "bundles module insert" on public.product_bundles for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));
create policy "bundles module update" on public.product_bundles for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));
create policy "bundles module delete" on public.product_bundles for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));

drop policy if exists "bundle_items - active member read" on public.bundle_items;
drop policy if exists "bundle_items - managers insert" on public.bundle_items;
drop policy if exists "bundle_items - managers update" on public.bundle_items;
drop policy if exists "bundle_items - managers delete" on public.bundle_items;
create policy "bundle items module select" on public.bundle_items for select
  using (public.has_org_modules(organization_id, array['inventory_management','sales_management']));
create policy "bundle items module insert" on public.bundle_items for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));
create policy "bundle items module update" on public.bundle_items for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));
create policy "bundle items module delete" on public.bundle_items for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['inventory_management']));

drop policy if exists "timesheets - active own or manager read" on public.timesheets;
drop policy if exists "timesheets - active own insert" on public.timesheets;
drop policy if exists "timesheets - managers update" on public.timesheets;
drop policy if exists "timesheets - managers delete" on public.timesheets;
create policy "timesheets module select" on public.timesheets for select
  using (public.has_org_modules(organization_id, array['workforce']) and (user_id = auth.uid() or public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])));
create policy "timesheets module insert" on public.timesheets for insert
  with check (user_id = auth.uid() and public.has_org_modules(organization_id, array['workforce']));
create policy "timesheets module update" on public.timesheets for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['workforce']));
create policy "timesheets module delete" on public.timesheets for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]) and public.has_org_modules(organization_id, array['workforce']));
