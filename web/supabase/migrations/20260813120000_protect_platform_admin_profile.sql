-- Users can edit only presentation fields on their own profile. Platform
-- privileges are assigned through the server-managed membership table.
revoke insert, update on public.profiles from anon, authenticated;
revoke insert (id, full_name, avatar_url, created_at, updated_at, is_platform_admin)
  on public.profiles from anon, authenticated;
revoke update (id, full_name, avatar_url, created_at, updated_at, is_platform_admin)
  on public.profiles from anon, authenticated;

grant update (full_name, avatar_url, updated_at) on public.profiles to authenticated;
