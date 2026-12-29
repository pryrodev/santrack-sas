-- Bootstrap SANTRACK platform administration for the designated account.
-- The account must already exist in Supabase Auth before this migration runs.
do $$
declare
  target_user_id uuid;
begin
  select id
    into target_user_id
  from auth.users
  where lower(email) = lower('nifelix97@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'Cannot seed SANTRACK super admin: nifelix97@gmail.com is not an existing Auth user';
  end if;

  insert into public.platform_admin_memberships (user_id, role)
  values (target_user_id, 'super_admin'::public.platform_role)
  on conflict (user_id, role) do nothing;

  update public.profiles
  set is_platform_admin = true
  where id = target_user_id;
end;
$$;
