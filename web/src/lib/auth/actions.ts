"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getPlatformRuntimeSettings } from "@/lib/admin/data";
import type { User } from "@supabase/supabase-js";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
export type AuthActionState = { error?: string; message?: string };

function authErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/fetch failed|failed to fetch|network|timeout/i.test(message)) return fallback;
  return message || fallback;
}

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

export async function signIn(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  // Design-preview mode (Supabase not configured yet): just enter the app.
  if (!configured()) redirect("/dashboard");

  const supabase = await createClient();
  let data: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["data"];
  let error: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["error"];
  try {
    ({ data, error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch (cause) {
    return { error: authErrorMessage(cause, "Could not reach the sign-in service. Check your connection and try again.") };
  }
  if (error) return { error: authErrorMessage(error, "Could not sign in. Try again.") };
  if (!data.user) return { error: "Could not load your account. Try signing in again." };

  let workspaceError: string | null;
  try {
    workspaceError = await completePendingWorkspaceSignup(supabase, data.user);
  } catch {
    workspaceError = "Workspace setup could not be completed.";
  }
  if (workspaceError) {
    await supabase.auth.signOut();
    return { error: `Could not finish workspace setup: ${workspaceError}` };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "");
  const companyName = String(formData.get("company_name") ?? "");

  if (!configured()) redirect("/dashboard");

  let platformSettings: Awaited<ReturnType<typeof getPlatformRuntimeSettings>>;
  try {
    platformSettings = await getPlatformRuntimeSettings();
  } catch (cause) {
    return { error: authErrorMessage(cause, "Could not verify workspace registration settings. Try again.") };
  }
  if (platformSettings.maintenanceMode) {
    return { error: "Workspace registration is paused during maintenance." };
  }
  if (!platformSettings.allowWorkspaceSignup) {
    return { error: "Workspace registration is currently closed." };
  }

  const supabase = await createClient();
  let data: Awaited<ReturnType<typeof supabase.auth.signUp>>["data"];
  let error: Awaited<ReturnType<typeof supabase.auth.signUp>>["error"];
  try {
    ({ data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: await getEmailConfirmationUrl(),
        data: { full_name: fullName, pending_workspace_name: companyName.trim() },
      },
    }));
  } catch (cause) {
    return { error: authErrorMessage(cause, "Could not reach the registration service. Check your connection and try again.") };
  }
  if (error) return { error: authErrorMessage(error, "Could not create your account. Try again.") };

  // If email confirmation is disabled we already have a session — create the
  // organization (multi-tenant workspace) and make this user its owner.
  if (data.session && data.user) {
    let workspaceError: string | null;
    try {
      workspaceError = await completePendingWorkspaceSignup(supabase, data.user);
    } catch {
      workspaceError = "Workspace setup could not be completed.";
    }
    if (workspaceError) {
      await supabase.auth.signOut();
      return { error: `Could not finish workspace setup: ${workspaceError}` };
    }
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  // Otherwise the user must confirm their email first.
  return { message: "Check your email to confirm your account. You can sign in after confirming." };
}

export async function signOut() {
  if (configured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
