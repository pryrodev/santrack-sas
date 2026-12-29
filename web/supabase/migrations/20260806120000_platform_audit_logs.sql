create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  summary text not null,
  target_type text not null,
  target_id uuid,
  severity public.log_severity not null default 'info',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_audit_logs_created_at_idx
  on public.platform_audit_logs (created_at desc);
create index if not exists platform_audit_logs_action_idx
  on public.platform_audit_logs (action, created_at desc);

alter table public.platform_audit_logs enable row level security;

drop policy if exists "platform auditors read platform audit logs" on public.platform_audit_logs;
create policy "platform auditors read platform audit logs"
  on public.platform_audit_logs
  for select
  using (
    public.is_platform_admin()
    or exists (
      select 1
      from public.platform_admin_memberships membership
      where membership.user_id = auth.uid()
        and membership.role = 'auditor'::public.platform_role
    )
  );

revoke all on public.platform_audit_logs from anon, authenticated;
grant select on public.platform_audit_logs to authenticated;
