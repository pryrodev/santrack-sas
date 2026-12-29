-- Rename only the untouched starter value. Preserve a platform name an admin
-- has already configured.
update public.platform_settings
set value = '"SANTRACK"'::jsonb,
    updated_at = now()
where key = 'platform_name'
  and value = '"SAS"'::jsonb;
