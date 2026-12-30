insert into public.platform_module_features
  (module_key, feature_key, name, description, default_enabled, sort_order)
values
  ('inventory_management', 'unit_conversions', 'Unit conversions and packaging', 'Define product pack sizes and receive whole packs as base stock units.', false, 80)
on conflict (module_key, feature_key) do update
set name = excluded.name,
    description = excluded.description,
    default_enabled = excluded.default_enabled,
    sort_order = excluded.sort_order;

create table if not exists public.product_unit_conversions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  code text not null,
  base_units_per_pack integer not null check (base_units_per_pack > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_unit_conversions_nonempty_name check (length(btrim(name)) > 0),
  constraint product_unit_conversions_nonempty_code check (length(btrim(code)) > 0),
  constraint product_unit_conversions_unique_code unique (organization_id, product_id, code)
);

create index if not exists product_unit_conversions_org_product_idx
  on public.product_unit_conversions (organization_id, product_id, is_active);

alter table public.product_unit_conversions enable row level security;
revoke all on public.product_unit_conversions from anon, authenticated;
drop policy if exists "workspace members read product unit conversions" on public.product_unit_conversions;
create policy "workspace members read product unit conversions"
  on public.product_unit_conversions for select to authenticated
  using (
    public.is_org_active_member(organization_id)
    and public.has_org_module_feature(organization_id, 'inventory_management', 'unit_conversions')
  );
grant select on public.product_unit_conversions to authenticated;

create or replace function public.create_product_unit_conversion(
  p_organization_id uuid,
  p_product_id uuid,
  p_name text,
  p_code text,
  p_base_units_per_pack integer
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'unit_conversions') then
    raise exception 'You do not have permission to manage product unit conversions.' using errcode = '42501';
  end if;
  if nullif(btrim(p_name), '') is null or nullif(btrim(p_code), '') is null
    or p_base_units_per_pack is null or p_base_units_per_pack < 2 then
    raise exception 'Enter a name, code and a pack size of at least two base units.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and organization_id = p_organization_id) then
    raise exception 'Product not found in this workspace.' using errcode = 'P0002';
  end if;
  insert into public.product_unit_conversions
    (organization_id, product_id, name, code, base_units_per_pack)
  values
    (p_organization_id, p_product_id, btrim(p_name), upper(btrim(p_code)), p_base_units_per_pack)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_product_unit_conversion_active(
  p_organization_id uuid,
  p_conversion_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager']::public.user_role[])
    or not public.has_org_module_feature(p_organization_id, 'inventory_management', 'unit_conversions') then
    raise exception 'You do not have permission to manage product unit conversions.' using errcode = '42501';
  end if;
  update public.product_unit_conversions
  set is_active = p_is_active, updated_at = now()
  where id = p_conversion_id and organization_id = p_organization_id;
  if not found then raise exception 'Unit conversion not found.' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.create_product_unit_conversion(uuid, uuid, text, text, integer) from public, anon;
grant execute on function public.create_product_unit_conversion(uuid, uuid, text, text, integer) to authenticated;
revoke execute on function public.set_product_unit_conversion_active(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_product_unit_conversion_active(uuid, uuid, boolean) to authenticated;
