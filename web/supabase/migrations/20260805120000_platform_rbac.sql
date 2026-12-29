-- Platform roles are global capabilities and remain separate from workspace roles.
alter table public.profiles
  add column if not exists is_platform_admin boolean not null default false;

do $$ begin
  create type public.platform_role as enum (
    'super_admin',
    'platform_operator',
    'support_agent',
    'billing_admin',
    'auditor',
    'settings_admin'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.platform_admin_memberships (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.platform_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create index if not exists platform_admin_memberships_role_idx
  on public.platform_admin_memberships (role);

create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select coalesce((
    select p.is_platform_admin
    from public.profiles p
    where p.id = auth.uid()
  ), false)
  or exists (
    select 1
    from public.platform_admin_memberships m
    where m.user_id = auth.uid()
      and m.role = 'super_admin'::public.platform_role
  );
$$;

alter table public.platform_admin_memberships enable row level security;

drop policy if exists "users read own platform roles" on public.platform_admin_memberships;
create policy "users read own platform roles"
  on public.platform_admin_memberships
  for select
  using (user_id = auth.uid() or public.is_platform_admin());

drop policy if exists "platform admins manage platform roles" on public.platform_admin_memberships;
create policy "platform admins manage platform roles"
  on public.platform_admin_memberships
  for all
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

grant select on public.platform_admin_memberships to authenticated;
