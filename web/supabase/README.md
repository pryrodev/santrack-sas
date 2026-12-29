# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Applying migrations

Run Supabase CLI commands from `web/` with pnpm:

```sh
pnpm db:status
pnpm db:push:dry
pnpm db:push
```

`db:push:dry` previews migrations for the linked remote project. `db:push` applies
pending migrations to that project and may prompt for confirmation. Link and
authenticate the CLI first with `supabase link` and `supabase login` when needed.

For a running local Supabase stack, use `pnpm db:push:local`. This applies pending
migrations without resetting local data. Do not use `supabase db reset` against a
database whose data you need to keep.

## Email delivery

SANTRACK sends authentication and platform emails through Resend. See
[EMAIL.md](./EMAIL.md) for the sender domain, template aliases, secret names,
and Supabase Auth Hook deployment steps.
