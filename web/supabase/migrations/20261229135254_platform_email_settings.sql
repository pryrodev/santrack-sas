create table if not exists public.platform_email_settings (
  singleton boolean primary key default true check (singleton),
  api_key_ciphertext text,
  api_key_iv text,
  sender_domain text not null default 'notification.santechconnect.com',
  from_name text not null default 'SANTRACK',
  from_email text not null default 'no-reply@notification.santechconnect.com',
  template_ids jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint platform_email_api_key_pair check (
    (api_key_ciphertext is null) = (api_key_iv is null)
  )
);

alter table public.platform_email_settings enable row level security;
revoke all on public.platform_email_settings from anon, authenticated;
grant all on public.platform_email_settings to service_role;
