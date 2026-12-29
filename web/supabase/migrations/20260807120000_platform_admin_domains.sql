-- Billing is manual metadata until a payment provider is configured.
alter table public.organizations
  add column if not exists is_active boolean not null default true;

create table if not exists public.platform_billing_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  monthly_price numeric(12,2) not null default 0 check (monthly_price >= 0),
  annual_price numeric(12,2) not null default 0 check (annual_price >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  included_users integer check (included_users is null or included_users > 0),
  included_products integer check (included_products is null or included_products > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_subscriptions (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  plan_id uuid references public.platform_billing_plans (id) on delete set null,
  status text not null default 'unconfigured'
    check (status in ('unconfigured', 'trialing', 'active', 'past_due', 'canceled')),
  billing_interval text not null default 'monthly'
    check (billing_interval in ('monthly', 'annual')),
  started_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  canceled_at timestamptz,
  internal_notes text not null default '',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_subscriptions (organization_id)
select organization.id
from public.organizations organization
on conflict (organization_id) do nothing;

create index if not exists platform_subscriptions_status_idx
  on public.platform_subscriptions (status, updated_at desc);

-- Admin-managed support queue. Customer-facing intake can be added separately.
create table if not exists public.platform_support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  subject text not null,
  requester_name text not null default '',
  requester_email text not null default '',
  category text not null default 'general',
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'waiting', 'closed')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_to uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists platform_support_tickets_queue_idx
  on public.platform_support_tickets (status, priority, updated_at desc);
create index if not exists platform_support_tickets_organization_idx
  on public.platform_support_tickets (organization_id, created_at desc);

create table if not exists public.platform_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.platform_support_tickets (id) on delete cascade,
  author_user_id uuid references auth.users (id) on delete set null,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists platform_support_messages_ticket_idx
  on public.platform_support_messages (ticket_id, created_at asc);

-- Known platform settings are validated by the server action that writes them.
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (key, value, description)
values
  ('platform_name', '"SANTRACK"'::jsonb, 'Name shown in platform administration.'),
  ('support_email', '""'::jsonb, 'Support contact shown to workspace users.'),
  ('allow_workspace_signup', 'true'::jsonb, 'Allow new workspace registration.'),
  ('maintenance_mode', 'false'::jsonb, 'Show a maintenance notice to workspace users.'),
  ('default_trial_days', '14'::jsonb, 'Trial duration applied to newly created subscriptions.')
on conflict (key) do nothing;

-- Self-service workspace registration follows the same default trial policy.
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
    organization_id,
    status,
    started_at,
    trial_ends_at,
    updated_by
  ) values (
    new_org.id,
    case when trial_days > 0 then 'trialing' else 'unconfigured' end,
    now(),
    case when trial_days > 0 then now() + make_interval(days => trial_days) else null end,
    auth.uid()
  );

  insert into public.platform_audit_logs (
    actor_user_id,
    action,
    summary,
    target_type,
    target_id,
    details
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

alter table public.platform_billing_plans enable row level security;
alter table public.platform_subscriptions enable row level security;
alter table public.platform_support_tickets enable row level security;
alter table public.platform_support_messages enable row level security;
alter table public.platform_settings enable row level security;

revoke all on public.platform_billing_plans from anon, authenticated;
revoke all on public.platform_subscriptions from anon, authenticated;
revoke all on public.platform_support_tickets from anon, authenticated;
revoke all on public.platform_support_messages from anon, authenticated;
revoke all on public.platform_settings from anon, authenticated;
