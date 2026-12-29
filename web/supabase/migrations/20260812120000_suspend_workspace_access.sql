-- Keep membership lookup available so the app can render its suspended state,
-- but require an active workspace for business data access and mutations.
create or replace function public.is_org_active_member(org uuid)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org
      and m.user_id = auth.uid()
      and o.is_active
  );
$$;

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
  select public.is_org_active_member(org)
    and coalesce(public.org_role(org) = any (allowed_roles), false);
$$;

-- A suspended owner cannot reactivate their workspace through the tenant API.
create or replace function public.is_org_admin(org uuid)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select public.is_org_active_member(org)
    and public.org_role(org) in ('owner'::public.user_role, 'admin'::public.user_role);
$$;

-- Workspace administrators can edit business profile fields but cannot change
-- the platform-controlled suspension flag or other system-owned identifiers.
revoke update on public.organizations from anon, authenticated;
grant update (name, currency, tax_rate) on public.organizations to authenticated;

-- Replace remaining member-only reads on workspace business tables.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'categories', 'brands', 'units', 'products', 'warehouses',
    'inventory_levels', 'stock_movements', 'customers'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'tenant select', table_name);
    execute format(
      'create policy %I on public.%I for select using (public.is_org_active_member(organization_id))',
      'active member select', table_name
    );
  end loop;
end $$;

drop policy if exists "bundles - member read" on public.product_bundles;
create policy "bundles - active member read" on public.product_bundles for select
  using (public.is_org_active_member(organization_id));
drop policy if exists "bundle_items - member read" on public.bundle_items;
create policy "bundle_items - active member read" on public.bundle_items for select
  using (public.is_org_active_member(organization_id));

drop policy if exists "timesheets - own or manager read" on public.timesheets;
drop policy if exists "timesheets - own insert" on public.timesheets;
create policy "timesheets - active own or manager read" on public.timesheets for select
  using (
    public.is_org_active_member(organization_id)
    and (
      user_id = auth.uid()
      or public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    )
  );
create policy "timesheets - active own insert" on public.timesheets for insert
  with check (user_id = auth.uid() and public.is_org_active_member(organization_id));

-- Staff and cashier POS writes must also be denied when their workspace is
-- suspended. Manager paths already go through has_org_role().
drop policy if exists "role insert" on public.sales_orders;
create policy "role insert" on public.sales_orders for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager','cashier']::public.user_role[])
    or (
      public.is_org_active_member(organization_id)
      and public.org_role(organization_id) = 'staff'::public.user_role
      and status = 'processing'::public.sales_status
      and payment_method = 'credit'::public.payment_method
      and account_id is null
    )
  );

drop policy if exists "role insert" on public.stock_movements;
create policy "role insert" on public.stock_movements for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager']::public.user_role[])
    or (
      public.is_org_active_member(organization_id)
      and public.org_role(organization_id) in ('staff'::public.user_role, 'cashier'::public.user_role)
      and type = 'sale'::public.movement_type
      and quantity < 0
    )
  );
