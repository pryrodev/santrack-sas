create table if not exists public.platform_email_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique check (template_key ~ '^santrack-[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 2 and 100),
  subject text not null check (length(subject) between 1 and 200),
  html_body text not null check (length(html_body) between 1 and 200000),
  text_body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

alter table public.platform_email_templates enable row level security;
revoke all on public.platform_email_templates from anon, authenticated;
grant all on public.platform_email_templates to service_role;

insert into public.platform_email_templates (template_key, name, subject, html_body, text_body)
values
  (
    'santrack-auth-signup',
    'Signup confirmation',
    'Confirm your SANTRACK account',
    $$<h1>Welcome to SANTRACK</h1><p>{{{NAME}}}, confirm your email address to finish setting up your account.</p><p><a href="{{{CONFIRMATION_URL}}}">Confirm email address</a></p><p>If you did not create this account, you can ignore this email.</p>$$,
    'Welcome to SANTRACK, {{{NAME}}}. Confirm your email address: {{{CONFIRMATION_URL}}}. If you did not create this account, ignore this email.'
  ),
  (
    'santrack-auth-invite',
    'Workspace invitation',
    'You are invited to SANTRACK',
    $$<h1>You are invited</h1><p>{{{NAME}}}, you have been invited to join SANTRACK.</p><p><a href="{{{CONFIRMATION_URL}}}">Accept invitation</a></p><p>This invitation was sent to {{{EMAIL}}}.</p>$$,
    '{{{NAME}}}, you have been invited to join SANTRACK. Accept the invitation: {{{CONFIRMATION_URL}}}. This invitation was sent to {{{EMAIL}}}.'
  ),
  (
    'santrack-auth-magic-link',
    'Sign-in link',
    'Your SANTRACK sign-in link',
    $$<h1>Sign in to SANTRACK</h1><p>Use this secure, one-time link to sign in.</p><p><a href="{{{CONFIRMATION_URL}}}">Sign in</a></p><p>If you did not request this link, you can ignore this email.</p>$$,
    'Use this secure, one-time link to sign in to SANTRACK: {{{CONFIRMATION_URL}}}. If you did not request it, ignore this email.'
  ),
  (
    'santrack-auth-recovery',
    'Password recovery',
    'Reset your SANTRACK password',
    $$<h1>Reset your password</h1><p>We received a request to reset the password for your SANTRACK account.</p><p><a href="{{{CONFIRMATION_URL}}}">Choose a new password</a></p><p>If you did not request a reset, you can ignore this email.</p>$$,
    'We received a request to reset your SANTRACK password. Choose a new password: {{{CONFIRMATION_URL}}}. If you did not request this, ignore this email.'
  ),
  (
    'santrack-auth-reauthentication',
    'Identity verification',
    'Verify your SANTRACK identity',
    $$<h1>Verify it is you</h1><p>Use the secure link below to verify your identity for this SANTRACK request.</p><p><a href="{{{CONFIRMATION_URL}}}">Verify identity</a></p><p>If you did not request this, secure your account at <a href="{{{SITE_URL}}}">SANTRACK</a>.</p>$$,
    'Verify your identity for this SANTRACK request: {{{CONFIRMATION_URL}}}. If you did not request this, visit {{{SITE_URL}}} to secure your account.'
  ),
  (
    'santrack-auth-email-change',
    'Email change notice',
    'Your SANTRACK email address is changing',
    $$<h1>Email address change requested</h1><p>A request was made to change the email address on your SANTRACK account to {{{NEW_EMAIL}}}.</p><p><a href="{{{CONFIRMATION_URL}}}">Review and confirm the request</a></p><p>If you did not request this change, contact your system administrator.</p>$$,
    'A request was made to change your SANTRACK email address to {{{NEW_EMAIL}}}. Review and confirm: {{{CONFIRMATION_URL}}}. If you did not request this, contact your system administrator.'
  ),
  (
    'santrack-auth-email-change-current',
    'Confirm email change (current address)',
    'Confirm the email change to your SANTRACK account',
    $$<h1>Confirm email change</h1><p>A request was made to change your SANTRACK account email to {{{NEW_EMAIL}}}.</p><p><a href="{{{CONFIRMATION_URL}}}">Review this change</a></p><p>If this was not you, contact your system administrator right away.</p>$$,
    'A request was made to change your SANTRACK account email to {{{NEW_EMAIL}}}. Review this change: {{{CONFIRMATION_URL}}}. If this was not you, contact your system administrator.'
  ),
  (
    'santrack-auth-email-change-new',
    'Confirm new email address',
    'Confirm your new SANTRACK email address',
    $$<h1>Confirm this email address</h1><p>Confirm {{{NEW_EMAIL}}} as the new email address for your SANTRACK account.</p><p><a href="{{{CONFIRMATION_URL}}}">Confirm new email address</a></p><p>If you did not request this change, you can ignore this email.</p>$$,
    'Confirm {{{NEW_EMAIL}}} as the new email address for your SANTRACK account: {{{CONFIRMATION_URL}}}. If you did not request this change, ignore this email.'
  ),
  (
    'santrack-auth-security-notification',
    'Account security notification',
    'A security update for your SANTRACK account',
    $$<h1>Account security update</h1><p>This is a notification about a security event on your SANTRACK account: {{{ACTION_TYPE}}}.</p><p>If you do not recognize this activity, visit <a href="{{{SITE_URL}}}">SANTRACK</a> and contact your system administrator.</p>$$,
    'This is a notification about a security event on your SANTRACK account: {{{ACTION_TYPE}}}. If you do not recognize this activity, visit {{{SITE_URL}}} and contact your system administrator.'
  )
on conflict (template_key) do nothing;
