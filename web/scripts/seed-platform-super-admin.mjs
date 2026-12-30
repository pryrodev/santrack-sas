import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const superAdminEmail = process.env.SANTRACK_SUPER_ADMIN_EMAIL?.trim().toLowerCase();

if (!url || !serviceKey || !superAdminEmail) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SANTRACK_SUPER_ADMIN_EMAIL in web/.env.local.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let targetUser = null;
for (let page = 1; page <= 100; page += 1) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) {
    console.error(`Could not list Auth users: ${error.message}`);
    process.exit(1);
  }
  targetUser = data.users.find((user) => (user.email ?? "").toLowerCase() === superAdminEmail) ?? null;
  if (targetUser || data.users.length < 1000) break;
}

if (!targetUser) {
  console.error(`No Auth account found for ${superAdminEmail}. Create/sign up that user in this Supabase project, then rerun pnpm db:seed:platform-admin.`);
  process.exit(1);
}

const { data: role, error: roleError } = await supabase
  .from("platform_roles")
  .select("role_key")
  .eq("role_key", "super_admin")
  .maybeSingle();

if (roleError || !role) {
  console.error("Super Admin role is missing. Apply the database migrations first.");
  process.exit(1);
}

const { error: membershipError } = await supabase
  .from("platform_admin_memberships")
  .upsert(
    { user_id: targetUser.id, role: "super_admin" },
    { onConflict: "user_id,role" },
  );

if (membershipError) {
  console.error(`Could not grant Super Admin access: ${membershipError.message}`);
  process.exit(1);
}

const { error: profileError } = await supabase
  .from("profiles")
  .update({ is_platform_admin: true })
  .eq("id", targetUser.id);

if (profileError) {
  console.error(`Super Admin role was assigned, but the compatibility profile flag could not be updated: ${profileError.message}`);
  process.exit(1);
}

console.log(`Granted Super Admin access to ${superAdminEmail} for ${new URL(url).host}.`);
