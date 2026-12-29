create table if not exists public.platform_modules (
  module_key text primary key,
  name text not null,
  description text not null default '',
  category text not null default 'business',
  default_enabled boolean not null default false,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_modules (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  module_key text not null references public.platform_modules (module_key) on delete restrict,
  enabled boolean not null default false,
  configuration jsonb not null default '{}'::jsonb,
  assigned_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, module_key)
);

insert into public.platform_modules (module_key, name, description, category, default_enabled, sort_order)
values
  ('sales_management', 'Sales Management', 'Quotes, orders, POS, returns, and sales reporting.', 'commercial', true, 10),
  ('inventory_management', 'Inventory Management', 'Products, stock levels, warehouses, transfers, and stocktakes.', 'operations', true, 20),
  ('customer_management', 'Customer Management', 'Customer profiles, activity, and customer reporting.', 'commercial', true, 30),
  ('purchasing', 'Purchasing', 'Suppliers, purchase orders, receiving, and returns.', 'operations', true, 40),
  ('finance', 'Finance', 'Accounts, income, expenses, transactions, and financial reporting.', 'finance', true, 50),
  ('workforce', 'Workforce', 'Timesheets and staff operations.', 'workforce', true, 60),
  ('loyalty', 'Loyalty', 'Customer loyalty programs and rewards.', 'commercial', false, 70),
  ('ai_intelligence', 'AI Intelligence', 'AI assistance and business insights.', 'intelligence', false, 80),
  ('business_reporting', 'Business Reporting', 'Cross-domain dashboards, scheduled reports, and analytics.', 'intelligence', true, 90)
on conflict (module_key) do nothing;

insert into public.organization_modules (organization_id, module_key, enabled)
select organization.id, module.module_key, module.default_enabled
from public.organizations organization
cross join public.platform_modules module
on conflict (organization_id, module_key) do nothing;

create index if not exists organization_modules_module_idx
  on public.organization_modules (module_key, enabled);

alter table public.platform_modules enable row level security;
alter table public.organization_modules enable row level security;
revoke all on public.platform_modules from anon, authenticated;
revoke all on public.organization_modules from anon, authenticated;

drop policy if exists "workspace members read their module access" on public.organization_modules;
create policy "workspace members read their module access"
  on public.organization_modules
  for select
  using (public.is_org_member(organization_id));
grant select on public.organization_modules to authenticated;

-- Self-service signups receive the module defaults defined by the platform.
create or replace function public.create_organization(org_name text, org_slug text default null)
returns public.organizations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_org public.organizations;
  trial_days integer := 14;
begin
  select case
    when jsonb_typeof(value) = 'number' then (value #>> '{}')::integer
    else 14
  end
  into trial_days
  from public.platform_settings
  where key = 'default_trial_days';
  trial_days := coalesce(trial_days, 14);
  if trial_days < 0 or trial_days > 365 then
    trial_days := 14;
  end if;

  insert into public.organizations (name, slug, created_by)
  values (org_name, coalesce(org_slug, lower(regexp_replace(org_name, '[^a-zA-Z0-9]+', '-', 'g'))), auth.uid())
  returning * into new_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (new_org.id, auth.uid(), 'owner');

  insert into public.platform_subscriptions (
    organization_id, status, started_at, trial_ends_at, updated_by
  ) values (
    new_org.id,
    case when trial_days > 0 then 'trialing' else 'unconfigured' end,
    now(),
    case when trial_days > 0 then now() + make_interval(days => trial_days) else null end,
    auth.uid()
  );

  insert into public.organization_modules (organization_id, module_key, enabled)
  select new_org.id, module.module_key, module.default_enabled
  from public.platform_modules module
  where module.available;

  insert into public.platform_audit_logs (
    actor_user_id, action, summary, target_type, target_id, details
  ) values (
    auth.uid(),
    'company.self_signup.created',
    'A company workspace was created through self-service registration',
    'company',
    new_org.id,
    jsonb_build_object('companyName', new_org.name)
  );

  return new_org;
end;
$$;
