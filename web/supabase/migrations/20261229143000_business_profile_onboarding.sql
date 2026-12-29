alter table public.organization_modules
  add column if not exists source text;

update public.organization_modules
set source = case when assigned_by is null then 'default' else 'admin_override' end
where source is null;

alter table public.organization_modules
  alter column source set default 'default',
  alter column source set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'organization_modules_source_check'
      and conrelid = 'public.organization_modules'::regclass
  ) then
    alter table public.organization_modules
      add constraint organization_modules_source_check
      check (source in ('default', 'onboarding', 'admin_override'));
  end if;
end;
$$;

create table if not exists public.organization_business_profiles (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  business_type text not null check (business_type in ('retail', 'wholesale', 'ecommerce', 'services', 'food_hospitality', 'other')),
  tracks_inventory boolean not null default false,
  uses_suppliers boolean not null default false,
  manages_finances boolean not null default true,
  team_size_range text not null check (team_size_range in ('solo', '2_10', '11_50', '51_plus')),
  wants_loyalty boolean not null default false,
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organization_business_profiles enable row level security;
revoke all on public.organization_business_profiles from anon, authenticated;
grant select on public.organization_business_profiles to authenticated;

drop policy if exists "workspace owners read their business profile" on public.organization_business_profiles;
create policy "workspace owners read their business profile"
  on public.organization_business_profiles
  for select
  using (
    exists (
      select 1
      from public.organization_members membership
      where membership.organization_id = organization_business_profiles.organization_id
        and membership.user_id = auth.uid()
        and membership.role = 'owner'
    )
  );

create or replace function public.complete_business_onboarding(
  p_organization_id uuid,
  p_business_type text,
  p_tracks_inventory boolean,
  p_uses_suppliers boolean,
  p_manages_finances boolean,
  p_team_size_range text,
  p_wants_loyalty boolean,
  p_module_keys text[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_id uuid := auth.uid();
  selected_module_keys text[] := coalesce(p_module_keys, '{}'::text[]);
begin
  if actor_id is null then
    raise exception 'Authentication is required to complete workspace setup.';
  end if;
  if not exists (
    select 1
    from public.organization_members membership
    where membership.organization_id = p_organization_id
      and membership.user_id = actor_id
      and membership.role = 'owner'
  ) then
    raise exception 'Only the workspace owner can complete business setup.';
  end if;
  if p_business_type is null or p_business_type not in ('retail', 'wholesale', 'ecommerce', 'services', 'food_hospitality', 'other') then
    raise exception 'Select a valid business type.';
  end if;
  if p_team_size_range is null or p_team_size_range not in ('solo', '2_10', '11_50', '51_plus') then
    raise exception 'Select a valid team size.';
  end if;
  if exists (
    select 1
    from unnest(selected_module_keys) selected(module_key)
    left join public.platform_modules catalog on catalog.module_key = selected.module_key
    where catalog.module_key is null or not catalog.available
  ) then
    raise exception 'One or more selected modules are not available.';
  end if;
  if exists (
    select 1 from public.platform_modules
    where module_key = 'sales_management' and available
  ) and not ('sales_management' = any(selected_module_keys)) then
    raise exception 'Sales Management must be enabled to complete workspace setup.';
  end if;
  if exists (
    select 1 from public.organization_business_profiles
    where organization_id = p_organization_id
  ) then
    raise exception 'Business setup is already complete.';
  end if;
  if p_tracks_inventory is null or p_uses_suppliers is null or p_manages_finances is null or p_wants_loyalty is null then
    raise exception 'Complete all business profile questions.';
  end if;

  insert into public.organization_business_profiles (
    organization_id,
    business_type,
    tracks_inventory,
    uses_suppliers,
    manages_finances,
    team_size_range,
    wants_loyalty
  ) values (
    p_organization_id,
    p_business_type,
    p_tracks_inventory,
    p_uses_suppliers,
    p_manages_finances,
    p_team_size_range,
    p_wants_loyalty
  );

  insert into public.organization_modules (
    organization_id,
    module_key,
    enabled,
    source,
    assigned_by,
    updated_at
  )
  select
    p_organization_id,
    catalog.module_key,
    catalog.module_key = any(selected_module_keys),
    'onboarding',
    actor_id,
    now()
  from public.platform_modules catalog
  where catalog.available
  on conflict (organization_id, module_key) do update
  set enabled = excluded.enabled,
      source = excluded.source,
      assigned_by = excluded.assigned_by,
      updated_at = excluded.updated_at;

  insert into public.audit_logs (organization_id, user_id, action, severity)
  values (p_organization_id, actor_id, 'business.onboarding.completed', 'info');
end;
$$;

revoke all on function public.complete_business_onboarding(uuid, text, boolean, boolean, boolean, text, boolean, text[]) from public, anon;
grant execute on function public.complete_business_onboarding(uuid, text, boolean, boolean, boolean, text, boolean, text[]) to authenticated;
