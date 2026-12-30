-- Platform administrator identity varies by developer and Supabase project.
-- Run `pnpm db:seed:platform-admin` after migrations with
-- SANTRACK_SUPER_ADMIN_EMAIL configured in that project's web/.env.local.
do $$
begin
  raise notice 'Platform Super Admin is configured per environment; run pnpm db:seed:platform-admin after this migration.';
end;
$$;
