-- Promote existing workspace admins to SANTRACK super admins and business
-- owners. The workspace membership remains so existing companies retain an
-- owner, while all future platform access is managed through platform roles.
insert into public.platform_admin_memberships (user_id, role)
select distinct membership.user_id, 'super_admin'::public.platform_role
from public.organization_members membership
where membership.role = 'admin'::public.user_role
on conflict (user_id, role) do nothing;

update public.organization_members
set role = 'owner'::public.user_role
where role = 'admin'::public.user_role;
