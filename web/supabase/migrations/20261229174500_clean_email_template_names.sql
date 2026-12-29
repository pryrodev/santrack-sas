update public.platform_email_templates
set name = regexp_replace(name, '^SANTRACK[[:space:]]*·[[:space:]]*', ''),
    updated_at = now()
where name ~ '^SANTRACK[[:space:]]*·[[:space:]]*';
