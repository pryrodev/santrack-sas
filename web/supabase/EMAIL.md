# SANTRACK email delivery

SANTRACK stores email templates in its own database and uses Resend for delivery. Supabase Auth still creates and verifies one-time tokens; the Supabase Send Email Hook forwards signed auth events to SANTRACK's template renderer. With the hook enabled, Supabase's built-in SMTP sender is not used.

## Sender domain

The system administrator configures the sender domain and identity from
Settings → Email. Start with `notification.santechconnect.com` and
`SANTRACK <no-reply@notification.santechconnect.com>`. The admin screen creates
the Resend domain, shows the DNS records Resend returns, and lets the admin
request another verification check after adding those records at the domain's
DNS provider.

## Secrets

The system administrator enters the Resend API key in Settings → Email. SANTRACK
encrypts it with AES-GCM before saving it to the service-only
`platform_email_settings` table. The key is never returned to the browser.
Encryption derives from `SUPABASE_SERVICE_ROLE_KEY`; if that key is rotated,
re-enter the Resend key in Settings → Email.

```dotenv
SEND_EMAIL_HOOK_SECRET=
```

`SEND_EMAIL_HOOK_SECRET` is generated in Supabase Dashboard → Authentication →
Hooks when creating the Send Email Hook. Keep the value exactly as Supabase
provides it, including the `v1,whsec_` prefix. This hook secret is infrastructure
configuration, separate from the Resend API key managed in SANTRACK.

## SANTRACK templates

Email template content and workflow mappings live in SANTRACK's database. The
platform templates migration creates the initial draft catalog. Create and
publish additional templates in System Settings → Email. Resend receives the
rendered subject, HTML, and text only when SANTRACK sends a message.

| SANTRACK email | Default SANTRACK template key |
| --- | --- | --- |
| Signup confirmation | `santrack-auth-signup` |
| Invitation | `santrack-auth-invite` |
| Magic link | `santrack-auth-magic-link` |
| Password recovery | `santrack-auth-recovery` |
| Reauthentication code | `santrack-auth-reauthentication` |
| Email change (new address only) | `santrack-auth-email-change` |
| Email change (current address) | `santrack-auth-email-change-current` |
| Email change (new address, secure change) | `santrack-auth-email-change-new` |
| Auth security notifications | `santrack-auth-security-notification` |

Templates use triple-brace variable syntax, such as `{{{NAME}}}`. The
available variables are `NAME`, `EMAIL`, `NEW_EMAIL`, `SITE_URL`, `ACTION_TYPE`,
`TOKEN`, and `CONFIRMATION_URL`. Auth links must use `{{{CONFIRMATION_URL}}}`;
the hook builds it from the signed
Supabase token hash and the redirect destination supplied by Supabase.
The shared server sender loads a published SANTRACK template, safely renders
its variables, and sends the finished content through Resend.

## Deploy and enable the hook

First apply the migration with the repository's migration workflow. Then create
the hook secret in Supabase Dashboard → Authentication → Hooks. Copy
`supabase/.env.email.example` to ignored `supabase/.env.email`, fill that one
secret, and from `web/` set it and deploy the public hook endpoint. The hook
verifies Supabase's signature itself, so the Edge Function JWT check must be
disabled:

```powershell
Copy-Item supabase/.env.email.example supabase/.env.email
pnpm exec supabase secrets set --env-file supabase/.env.email
pnpm exec supabase functions deploy send-auth-email --no-verify-jwt
```

Then finish the hook in Supabase Dashboard → Authentication → Hooks, choose
**HTTP**, and set its URI to:

```text
https://<project-ref>.supabase.co/functions/v1/send-auth-email
```

Paste the same generated hook secret into the hook configuration and save it. Keep
the Email provider enabled and email confirmations enabled. Do not configure
SMTP as the delivery path.

## Local development

Use Supabase's local email preview for local auth flows unless a local Send
Email Hook has been configured. For local Resend sends, configure the key from
Settings → Email in the local app and point the local Auth Hook at the function.
Do not send real messages from tests.
