-- Keep workspace role permissions enforced by Postgres as well as Server Actions.
create or replace function public.has_org_role(
  org uuid,
  allowed_roles public.user_role[]
)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select coalesce(public.org_role(org) = any (allowed_roles), false);
$$;

-- Product and inventory information is visible to workspace members. Writes to
-- catalog and warehouse configuration belong to owners, admins, and managers.
drop policy if exists "tenant insert" on public.categories;
drop policy if exists "tenant update" on public.categories;
drop policy if exists "tenant delete" on public.categories;
create policy "role insert" on public.categories for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.categories for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.categories for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.brands;
drop policy if exists "tenant update" on public.brands;
drop policy if exists "tenant delete" on public.brands;
create policy "role insert" on public.brands for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.brands for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.brands for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.units;
drop policy if exists "tenant update" on public.units;
drop policy if exists "tenant delete" on public.units;
create policy "role insert" on public.units for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.units for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.units for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.products;
drop policy if exists "tenant update" on public.products;
drop policy if exists "tenant delete" on public.products;
create policy "role insert" on public.products for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.products for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.products for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.warehouses;
drop policy if exists "tenant update" on public.warehouses;
drop policy if exists "tenant delete" on public.warehouses;
create policy "role insert" on public.warehouses for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.warehouses for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.warehouses for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

-- POS staff and cashiers need to update stock as part of an authorized sale;
-- inventory configuration remains restricted to operations managers.
drop policy if exists "tenant insert" on public.inventory_levels;
drop policy if exists "tenant update" on public.inventory_levels;
drop policy if exists "tenant delete" on public.inventory_levels;
create policy "role insert" on public.inventory_levels for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','staff','cashier']::public.user_role[]));
create policy "role update" on public.inventory_levels for update
  using (public.has_org_role(organization_id, array['owner','admin','manager','staff','cashier']::public.user_role[]));
create policy "role delete" on public.inventory_levels for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.stock_movements;
drop policy if exists "tenant update" on public.stock_movements;
drop policy if exists "tenant delete" on public.stock_movements;
create policy "role insert" on public.stock_movements for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    or (
      public.org_role(organization_id) in ('staff'::public.user_role, 'cashier'::public.user_role)
      and type = 'sale'::public.movement_type
      and quantity < 0
    )
  );
create policy "role update" on public.stock_movements for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.stock_movements for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

-- Customers are used by sales and POS roles. Their workspace membership grants
-- access to customer records, while finance-only users retain read access too.
drop policy if exists "tenant insert" on public.customers;
drop policy if exists "tenant update" on public.customers;
drop policy if exists "tenant delete" on public.customers;
create policy "role insert" on public.customers for insert
  with check (public.is_org_member(organization_id));
create policy "role update" on public.customers for update
  using (public.is_org_member(organization_id));
create policy "role delete" on public.customers for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

-- A staff member may create a POS order, but only payment-capable roles may
-- settle or edit an existing order.
drop policy if exists "tenant insert" on public.sales_orders;
drop policy if exists "tenant update" on public.sales_orders;
drop policy if exists "tenant delete" on public.sales_orders;
drop policy if exists "tenant select" on public.sales_orders;
create policy "role select" on public.sales_orders for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "role insert" on public.sales_orders for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager','cashier']::public.user_role[])
    or (
      public.org_role(organization_id) = 'staff'::public.user_role
      and status = 'processing'::public.sales_status
      and payment_method = 'credit'::public.payment_method
      and account_id is null
    )
  );
create policy "role update" on public.sales_orders for update
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "role delete" on public.sales_orders for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.sales_order_items;
drop policy if exists "tenant update" on public.sales_order_items;
drop policy if exists "tenant delete" on public.sales_order_items;
drop policy if exists "tenant select" on public.sales_order_items;
create policy "role select" on public.sales_order_items for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "role insert" on public.sales_order_items for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','staff','cashier']::public.user_role[]));
create policy "role update" on public.sales_order_items for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.sales_order_items for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

-- Purchasing workflows are reserved for owners, admins, and managers.
drop policy if exists "tenant insert" on public.suppliers;
drop policy if exists "tenant update" on public.suppliers;
drop policy if exists "tenant delete" on public.suppliers;
drop policy if exists "tenant select" on public.suppliers;
create policy "role select" on public.suppliers for select
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role insert" on public.suppliers for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.suppliers for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.suppliers for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.purchase_orders;
drop policy if exists "tenant update" on public.purchase_orders;
drop policy if exists "tenant delete" on public.purchase_orders;
drop policy if exists "tenant select" on public.purchase_orders;
create policy "role select" on public.purchase_orders for select
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role insert" on public.purchase_orders for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.purchase_orders for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.purchase_orders for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.purchase_order_items;
drop policy if exists "tenant update" on public.purchase_order_items;
drop policy if exists "tenant delete" on public.purchase_order_items;
drop policy if exists "tenant select" on public.purchase_order_items;
create policy "role select" on public.purchase_order_items for select
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role insert" on public.purchase_order_items for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.purchase_order_items for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role delete" on public.purchase_order_items for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

-- Payment rows are written by operational workflows and settlement actions;
-- accountant/owner/admin roles retain control over edits and removal.
drop policy if exists "tenant insert" on public.transactions;
drop policy if exists "tenant update" on public.transactions;
drop policy if exists "tenant delete" on public.transactions;
drop policy if exists "tenant select" on public.transactions;
create policy "role select" on public.transactions for select
  using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "role insert" on public.transactions for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "role update" on public.transactions for update
  using (public.has_org_role(organization_id, array['owner','admin','accountant']::public.user_role[]));
create policy "role delete" on public.transactions for delete
  using (public.has_org_role(organization_id, array['owner','admin','accountant']::public.user_role[]));

-- Cashiers need account data to take payments; only finance/operations managers
-- may change the account list.
drop policy if exists "payment_accounts - member all" on public.payment_accounts;
create policy "payment_accounts - settlement roles read" on public.payment_accounts
  for select using (public.has_org_role(organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[]));
create policy "payment_accounts - managers insert" on public.payment_accounts
  for insert with check (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]));
create policy "payment_accounts - managers update" on public.payment_accounts
  for update using (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]));
create policy "payment_accounts - managers delete" on public.payment_accounts
  for delete using (public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[]));

-- Feature tables have their own original member-wide policies, so replace
-- those explicitly to keep direct PostgREST writes behind the same role rules.
drop policy if exists "bundles - member all" on public.product_bundles;
create policy "bundles - member read" on public.product_bundles for select
  using (public.is_org_member(organization_id));
create policy "bundles - managers insert" on public.product_bundles for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "bundles - managers update" on public.product_bundles for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "bundles - managers delete" on public.product_bundles for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "bundle_items - member all" on public.bundle_items;
create policy "bundle_items - member read" on public.bundle_items for select
  using (public.is_org_member(organization_id));
create policy "bundle_items - managers insert" on public.bundle_items for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "bundle_items - managers update" on public.bundle_items for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "bundle_items - managers delete" on public.bundle_items for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "shipments - member all" on public.shipments;
create policy "shipments - managers read" on public.shipments for select
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "shipments - managers insert" on public.shipments for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "shipments - managers update" on public.shipments for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "shipments - managers delete" on public.shipments for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "timesheets - member all" on public.timesheets;
create policy "timesheets - own or manager read" on public.timesheets for select
  using (user_id = auth.uid() or public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "timesheets - own insert" on public.timesheets for insert
  with check (user_id = auth.uid() and public.is_org_member(organization_id));
create policy "timesheets - managers update" on public.timesheets for update
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "timesheets - managers delete" on public.timesheets for delete
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));

drop policy if exists "tenant insert" on public.audit_logs;
drop policy if exists "tenant update" on public.audit_logs;
drop policy if exists "tenant delete" on public.audit_logs;
drop policy if exists "tenant select" on public.audit_logs;
create policy "role select" on public.audit_logs for select
  using (public.has_org_role(organization_id, array['owner','admin']::public.user_role[]));
create policy "role insert" on public.audit_logs for insert
  with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[]));
create policy "role update" on public.audit_logs for update
  using (public.has_org_role(organization_id, array['owner','admin']::public.user_role[]));
create policy "role delete" on public.audit_logs for delete
  using (public.has_org_role(organization_id, array['owner','admin']::public.user_role[]));
