-- Remove the legacy SANTRACK Workspace tenant that existed only to bootstrap
-- platform administrators. Keep platform_admin_memberships and auth accounts.
-- The guard leaves any workspace with a non-platform user untouched.
do $$
declare
  legacy_workspace_ids uuid[];
begin
  select array_agg(organization.id)
    into legacy_workspace_ids
  from public.organizations organization
  where lower(trim(organization.name)) = 'sas workspace'
    and exists (
      select 1
      from public.organization_members membership
      where membership.organization_id = organization.id
    )
    and not exists (
      select 1
      from public.organization_members membership
      where membership.organization_id = organization.id
        and not exists (
          select 1
          from public.platform_admin_memberships platform_admin
          where platform_admin.user_id = membership.user_id
        )
    );

  if legacy_workspace_ids is not null then
    delete from public.organizations
    where id = any(legacy_workspace_ids);
  end if;
end;
$$;
