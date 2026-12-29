"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getPlatformRuntimeSettings } from "@/lib/admin/data";
import type { User } from "@supabase/supabase-js";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function getEmailConfirmationUrl() {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (configuredSiteUrl) return new URL("/auth/confirm", configuredSiteUrl).toString();

  const requestHeaders = await headers();
  const host = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))
    ?.split(",")[0]
    ?.trim();
  if (!host) return undefined;

  const forwardedProtocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
    ? forwardedProtocol
    : host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
  return `${protocol}://${host}/auth/confirm`;
}

async function completePendingWorkspaceSignup(
  supabase: SupabaseServerClient,
  user: User,
): Promise<string | null> {
  const pendingWorkspaceName = user.user_metadata?.pending_workspace_name;
  if (typeof pendingWorkspaceName !== "string" || !pendingWorkspaceName.trim()) return null;

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (membershipError) return membershipError.message;

  if (!membership) {
    const { error } = await supabase.rpc("create_organization", {
      org_name: pendingWorkspaceName.trim(),
    });
    if (error) return error.message;
  }

  // The membership check makes a failed metadata cleanup safe to retry later.
  await supabase.auth.updateUser({ data: { pending_workspace_name: null } });
  return null;
}

function configured() {
  return (
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  // Design-preview mode (Supabase not configured yet): just enter the app.
  if (!configured()) redirect("/dashboard");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  const workspaceError = await completePendingWorkspaceSignup(supabase, data.user);
  if (workspaceError) {
    await supabase.auth.signOut();
    redirect(`/login?error=${encodeURIComponent(`Could not finish workspace setup: ${workspaceError}`)}`);
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "");
  const companyName = String(formData.get("company_name") ?? "");

  if (!configured()) redirect("/dashboard");

  const platformSettings = await getPlatformRuntimeSettings();
  if (platformSettings.maintenanceMode) {
    redirect("/register?error=Workspace%20registration%20is%20paused%20during%20maintenance.");
  }
  if (!platformSettings.allowWorkspaceSignup) {
    redirect("/register?error=Workspace%20registration%20is%20currently%20closed.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: await getEmailConfirmationUrl(),
      data: { full_name: fullName, pending_workspace_name: companyName.trim() },
    },
  });
  if (error) {
    redirect(`/register?error=${encodeURIComponent(error.message)}`);
  }

  // If email confirmation is disabled we already have a session — create the
  // organization (multi-tenant workspace) and make this user its owner.
  if (data.session && data.user) {
    const workspaceError = await completePendingWorkspaceSignup(supabase, data.user);
    if (workspaceError) {
      redirect(`/register?error=${encodeURIComponent(workspaceError)}`);
    }
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  // Otherwise the user must confirm their email first.
  redirect("/login?message=Check%20your%20email%20to%20confirm%20your%20account");
}

export async function signOut() {
  if (configured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
