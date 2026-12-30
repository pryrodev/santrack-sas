insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'stock_reservations', 'Reservations and availability', 'Reserve stock manually and review reserved and available quantities.', false, 100)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;

create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reference text,
  notes text,
  status text not null default 'active' check (status in ('active', 'released', 'fulfilled', 'expired')),
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_reservations_active_product_idx
  on public.inventory_reservations (organization_id, product_id, expires_at)
  where status = 'active';

alter table public.inventory_reservations enable row level security;
revoke all on public.inventory_reservations from anon, authenticated;
drop policy if exists "workspace members read inventory reservations" on public.inventory_reservations;
create policy "workspace members read inventory reservations"
  on public.inventory_reservations for select to authenticated
  using (
    public.is_org_active_member(organization_id)
    and public.has_org_module_feature(organization_id, 'inventory_management', 'stock_reservations')
  );
grant select on public.inventory_reservations to authenticated;

create or replace function public.create_inventory_reservation(
  p_organization_id uuid,
  p_product_id uuid,
  p_quantity integer,
  p_reference text default null,
  p_notes text default null,
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_on_hand bigint;
  v_reserved bigint;
  v_id uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'stock_reservations') then
    raise exception 'You do not have permission to reserve inventory.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Reservation quantity must be greater than zero.' using errcode = '22023'; end if;
  perform 1 from public.products where id = p_product_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  select coalesce(sum(quantity), 0) into v_on_hand from public.inventory_levels
  where organization_id = p_organization_id and product_id = p_product_id;
  select coalesce(sum(quantity), 0) into v_reserved from public.inventory_reservations
  where organization_id = p_organization_id and product_id = p_product_id and status = 'active'
    and (expires_at is null or expires_at > now());
  if v_on_hand - v_reserved < p_quantity then
    raise exception 'Only % units are available to reserve.', greatest(v_on_hand - v_reserved, 0) using errcode = '23514';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then raise exception 'Expiry must be in the future.' using errcode = '22023'; end if;
  insert into public.inventory_reservations
    (organization_id, product_id, quantity, reference, notes, expires_at, created_by)
  values (p_organization_id, p_product_id, p_quantity, nullif(btrim(p_reference), ''), nullif(btrim(p_notes), ''), p_expires_at, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_inventory_reservation_status(
  p_organization_id uuid,
  p_reservation_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'stock_reservations') then
    raise exception 'You do not have permission to manage reservations.' using errcode = '42501';
  end if;
  if p_status not in ('released', 'fulfilled') then raise exception 'Invalid reservation status.' using errcode = '22023'; end if;
  update public.inventory_reservations set status = p_status, updated_at = now()
  where id = p_reservation_id and organization_id = p_organization_id and status = 'active';
  if not found then raise exception 'Active reservation not found.' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.create_inventory_reservation(uuid, uuid, integer, text, text, timestamptz) from public, anon;
grant execute on function public.create_inventory_reservation(uuid, uuid, integer, text, text, timestamptz) to authenticated;
revoke execute on function public.set_inventory_reservation_status(uuid, uuid, text) from public, anon;
grant execute on function public.set_inventory_reservation_status(uuid, uuid, text) to authenticated;
