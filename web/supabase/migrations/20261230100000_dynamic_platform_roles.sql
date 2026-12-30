-- Platform roles are configurable permission bundles. Keep the permission
-- catalog code-backed while allowing Super Admins to create custom roles.
create table if not exists public.platform_permissions (
  permission_key text primary key,
  label text not null,
  description text not null default '',
  sort_order integer not null default 0
);

insert into public.platform_permissions (permission_key, label, description, sort_order)
values
  ('overview.read', 'View overview', 'Open the SANTRACK administration overview.', 10),
  ('companies.read', 'View companies', 'View business workspaces.', 20),
  ('companies.create', 'Create companies', 'Create business workspaces and owner invitations.', 30),
  ('companies.status.update', 'Suspend or reactivate companies', 'Change a business workspace status.', 40),
  ('users.read', 'View users', 'View user accounts and workspace membership.', 50),
  ('users.manage', 'Manage users', 'Manage user access across workspaces.', 60),
  ('platform_admins.read', 'View administrators', 'View SANTRACK platform administrators.', 70),
  ('platform_admins.manage', 'Manage administrators', 'Invite and manage SANTRACK platform administrators.', 80),
  ('billing.read', 'View billing', 'View platform plans and subscriptions.', 90),
  ('billing.manage', 'Manage billing', 'Create plans and manage subscriptions.', 100),
  ('support.read', 'View support', 'View platform support cases.', 110),
  ('support.manage', 'Manage support', 'Manage support cases and internal notes.', 120),
  ('audit_logs.read', 'View audit logs', 'View platform audit activity.', 130),
  ('audit_logs.manage', 'Manage audit logs', 'Remove platform audit entries.', 140),
  ('settings.manage', 'Manage system settings', 'Manage SANTRACK system and email settings.', 150),
  ('modules.read', 'View modules', 'View the business module catalog.', 160),
  ('modules.manage', 'Manage modules', 'Manage module availability and workspace assignments.', 170)
on conflict (permission_key) do update set
  label = excluded.label,
  description = excluded.description,
  sort_order = excluded.sort_order;

create table if not exists public.platform_roles (
  role_key text primary key check (role_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  name text not null,
  description text not null default '',
  hierarchy_level integer not null default 100 check (hierarchy_level between 0 and 9999),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.platform_roles (role_key, name, description, hierarchy_level, is_system)
values
  ('super_admin', 'Super Admin', 'Full access to SANTRACK platform administration.', 9999, true),
  ('platform_operator', 'Operator', 'Manage companies, users, and business modules.', 100, true),
  ('support_agent', 'Support Agent', 'Manage company support cases.', 100, true),
  ('billing_admin', 'Billing Admin', 'Manage platform billing and subscriptions.', 100, true),
  ('auditor', 'Auditor', 'Review companies, administrators, and audit activity.', 100, true),
  ('settings_admin', 'Settings Admin', 'Manage SANTRACK system settings.', 100, true)
on conflict (role_key) do nothing;

create table if not exists public.platform_role_permissions (
  role_key text not null references public.platform_roles (role_key) on delete cascade,
  permission_key text not null references public.platform_permissions (permission_key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_key, permission_key)
);

insert into public.platform_role_permissions (role_key, permission_key)
select 'super_admin', permission_key from public.platform_permissions
on conflict do nothing;

insert into public.platform_role_permissions (role_key, permission_key)
values
  ('platform_operator', 'overview.read'),
  ('platform_operator', 'companies.read'),
  ('platform_operator', 'companies.create'),
  ('platform_operator', 'companies.status.update'),
  ('platform_operator', 'users.read'),
  ('platform_operator', 'users.manage'),
  ('platform_operator', 'modules.read'),
  ('platform_operator', 'modules.manage'),
  ('support_agent', 'overview.read'),
  ('support_agent', 'companies.read'),
  ('support_agent', 'users.read'),
  ('support_agent', 'support.read'),
  ('support_agent', 'support.manage'),
  ('billing_admin', 'overview.read'),
  ('billing_admin', 'companies.read'),
  ('billing_admin', 'billing.read'),
  ('billing_admin', 'billing.manage'),
  ('auditor', 'overview.read'),
  ('auditor', 'companies.read'),
  ('auditor', 'users.read'),
  ('auditor', 'platform_admins.read'),
  ('auditor', 'audit_logs.read'),
  ('settings_admin', 'overview.read'),
  ('settings_admin', 'settings.manage')
on conflict do nothing;

-- The audit policy references the old enum column, so drop it before the
-- membership role type conversion and recreate it against permission grants.
drop policy if exists "platform auditors read platform audit logs" on public.platform_audit_logs;

alter table public.platform_admin_memberships
  alter column role type text using role::text;

alter table public.platform_admin_memberships
  add constraint platform_admin_memberships_role_fkey
  foreign key (role) references public.platform_roles (role_key) on update cascade on delete restrict;

drop type if exists public.platform_role;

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
      and m.role = 'super_admin'
  );
$$;

create policy "platform admins with audit permission read platform audit logs"
  on public.platform_audit_logs
  for select to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1
      from public.platform_admin_memberships membership
      join public.platform_role_permissions role_permission
        on role_permission.role_key = membership.role
      where membership.user_id = auth.uid()
        and role_permission.permission_key = 'audit_logs.read'
    )
  );

alter table public.platform_permissions enable row level security;
alter table public.platform_roles enable row level security;
alter table public.platform_role_permissions enable row level security;

drop policy if exists "authenticated users can read platform permissions" on public.platform_permissions;
create policy "authenticated users can read platform permissions"
  on public.platform_permissions for select to authenticated using (true);

drop policy if exists "authenticated users can read platform roles" on public.platform_roles;
create policy "authenticated users can read platform roles"
  on public.platform_roles for select to authenticated using (
    (role_key = 'super_admin' and public.is_platform_admin())
    or (role_key <> 'super_admin' and exists (
      select 1 from public.platform_admin_memberships m
      where m.user_id = auth.uid() and m.role = role_key
    ))
  );

drop policy if exists "authenticated users can read platform role permissions" on public.platform_role_permissions;
create policy "authenticated users can read platform role permissions"
  on public.platform_role_permissions for select to authenticated using (
    (role_key = 'super_admin' and public.is_platform_admin())
    or (role_key <> 'super_admin' and exists (
      select 1 from public.platform_admin_memberships m
      where m.user_id = auth.uid() and m.role = role_key
    ))
  );

grant select on public.platform_permissions to authenticated;
grant select on public.platform_roles to authenticated;
grant select on public.platform_role_permissions to authenticated;
