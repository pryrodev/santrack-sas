-- The legacy SAS Workspace is internal bootstrap data, not a customer tenant.
-- Remove its organization and cascading workspace records while retaining
-- auth.users and SANTRACK platform-admin memberships.
delete from public.organizations
where lower(trim(name)) = 'sas workspace';
