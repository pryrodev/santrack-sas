"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/org";
import { getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission, PLATFORM_ROLES, type PlatformRole } from "@/lib/admin/permissions";
import type { Json } from "@/lib/supabase/database.types";
import { INVENTORY_FEATURES, isInventoryFeatureKey } from "@/features/platform/modules/inventoryFeatures";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const ORG_ROLES = ["manager", "staff", "cashier", "accountant"] as const;
const MISSING_KEY =
  "User creation isn't configured yet. Add SUPABASE_SERVICE_ROLE_KEY to the server environment (.env.local) and restart.";

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function recordPlatformAudit(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  event: {
    actorUserId: string | null;
    action: string;
    summary: string;
    targetType: string;
    targetId: string | null;
    severity?: "info" | "warning" | "critical";
    details?: Json;
  },
) {
  const { error } = await admin.from("platform_audit_logs").insert({
    actor_user_id: event.actorUserId,
    action: event.action,
    summary: event.summary,
    target_type: event.targetType,
    target_id: event.targetId,
    severity: event.severity ?? "info",
    details: event.details ?? {},
  });
  if (error) console.error("Could not record audit event.", { action: event.action, error: error.message });
}

/** Deletes one platform audit entry and retains an audit record of the deletion. */
export async function deletePlatformAuditEvent(eventId: string): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "audit_logs.manage")) {
    return { ok: false, error: "Only a platform super admin can delete audit entries." };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
    return { ok: false, error: "Invalid audit entry." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { data: event, error: readError } = await admin
    .from("platform_audit_logs")
    .select("id, action, summary")
    .eq("id", eventId)
    .maybeSingle();
  if (readError) return { ok: false, error: "Could not load the audit entry." };
  if (!event) return { ok: false, error: "This audit entry no longer exists." };

  const { data: deleted, error: deleteError } = await admin
    .from("platform_audit_logs")
    .delete()
    .eq("id", eventId)
    .select("id")
    .maybeSingle();
  if (deleteError || !deleted) return { ok: false, error: deleteError?.message ?? "Could not delete the audit entry." };

  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "audit.event.deleted",
    summary: `Deleted platform audit event: ${event.summary}`,
    targetType: "platform_audit_log",
    targetId: eventId,
    severity: "warning",
    details: { deletedAction: event.action, deletedSummary: event.summary },
  });
  revalidatePath("/platform/audit");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Company admin creates a user inside their OWN organization.
// ---------------------------------------------------------------------------
export async function createOrgUser(formData: FormData): Promise<ActionResult> {
  const org = await getActiveOrg();
  if (!org) return { ok: false, error: "You are not signed in." };
  if (!org.active) return { ok: false, error: "This workspace is suspended. Contact SANTRACK support." };
  if (!(org.role === "owner" || org.role === "admin")) {
    return { ok: false, error: "Only owners and admins can create users." };
  }

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "staff");

  if (!fullName) return { ok: false, error: "Enter the person's name." };
  if (!validEmail(email)) return { ok: false, error: "Enter a valid email address." };
  if (password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
  if (!ORG_ROLES.includes(role as (typeof ORG_ROLES)[number])) {
    return { ok: false, error: "Pick a valid role." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };

  // 1. Create the auth user (email pre-confirmed so they can sign in immediately).
  //    The handle_new_user trigger creates their profile from user_metadata.
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createErr || !created.user) {
    return { ok: false, error: createErr?.message ?? "Could not create the user." };
  }

  // 2. Add them to this organization with the chosen role.
  const { error: memberErr } = await admin.from("organization_members").insert({
    organization_id: org.orgId,
    user_id: created.user.id,
    role,
  });
  if (memberErr) {
    // Roll back the orphaned auth user so the admin can retry cleanly.
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: memberErr.message };
  }

  revalidatePath("/roles");
  revalidatePath("/admin");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Platform admin creates a new company (organization) + its owner user.
// ---------------------------------------------------------------------------
export async function createCompany(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.create")) {
    return { ok: false, error: "You do not have permission to create companies." };
  }

  const companyName = String(formData.get("company_name") ?? "").trim();
  const currency = String(formData.get("currency") ?? "USD").trim().toUpperCase() || "USD";
  const ownerName = String(formData.get("owner_name") ?? "").trim();
  const ownerEmail = String(formData.get("owner_email") ?? "").trim().toLowerCase();
  const ownerPassword = String(formData.get("owner_password") ?? "");

  if (!companyName) return { ok: false, error: "Enter a company name." };
  if (!ownerName) return { ok: false, error: "Enter the owner's name." };
  if (!validEmail(ownerEmail)) return { ok: false, error: "Enter a valid owner email." };
  if (ownerPassword.length < 6) return { ok: false, error: "Owner password must be at least 6 characters." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };

  // 1. Create the owner's auth user (profile auto-created by trigger).
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: ownerEmail,
    password: ownerPassword,
    email_confirm: true,
    user_metadata: { full_name: ownerName },
  });
  if (createErr || !created.user) {
    return { ok: false, error: createErr?.message ?? "Could not create the owner account." };
  }
  const ownerId = created.user.id;

  // 2. Create the organization owned by them.
  const { data: orgRow, error: orgErr } = await admin
    .from("organizations")
    .insert({ name: companyName, currency, created_by: ownerId })
    .select("id")
    .single();
  if (orgErr || !orgRow) {
    await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: orgErr?.message ?? "Could not create the company." };
  }

  // 3. Make them the owner member.
  const { error: memberErr } = await admin
    .from("organization_members")
    .insert({ organization_id: (orgRow as { id: string }).id, user_id: ownerId, role: "owner" });
  if (memberErr) {
    await admin.from("organizations").delete().eq("id", (orgRow as { id: string }).id);
    await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: memberErr.message };
  }

  const companyId = (orgRow as { id: string }).id;
  const { data: trialSetting } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "default_trial_days")
    .maybeSingle();
  const configuredTrialDays = Number(trialSetting?.value ?? 14);
  const trialDays = Number.isInteger(configuredTrialDays) && configuredTrialDays >= 0 && configuredTrialDays <= 365
    ? configuredTrialDays
    : 14;
  const now = new Date();
  const trialEndsAt = trialDays > 0
    ? new Date(now.getTime() + trialDays * 86_400_000).toISOString()
    : null;
  const { error: subscriptionError } = await admin.from("platform_subscriptions").insert({
    organization_id: companyId,
    status: trialDays > 0 ? "trialing" : "unconfigured",
    started_at: now.toISOString(),
    trial_ends_at: trialEndsAt,
    updated_by: context.userId,
  });
  if (subscriptionError) {
    await admin.from("organizations").delete().eq("id", companyId);
    await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: "Could not initialize the company subscription." };
  }

  const { data: defaultModules, error: modulesError } = await admin.from("platform_modules")
    .select("module_key")
    .eq("available", true)
    .eq("default_enabled", true);
  if (modulesError) {
    await admin.from("organizations").delete().eq("id", companyId);
    await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: "Could not initialize company modules." };
  }
  if (defaultModules?.length) {
    const { error: assignmentError } = await admin.from("organization_modules").insert(
      defaultModules.map((module) => ({ organization_id: companyId, module_key: module.module_key, enabled: true })),
    );
    if (assignmentError) {
      await admin.from("organizations").delete().eq("id", companyId);
      await admin.auth.admin.deleteUser(ownerId);
      return { ok: false, error: "Could not initialize company modules." };
    }
  }

  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "company.created",
    summary: `Created company ${companyName}`,
    targetType: "company",
    targetId: companyId,
    details: { companyName, currency, ownerUserId: ownerId },
  });

  revalidatePath("/platform");
  revalidatePath("/settings");
  return { ok: true };
}

export async function createBillingPlan(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "billing.manage")) {
    return { ok: false, error: "You do not have permission to manage billing plans." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const currency = String(formData.get("currency") ?? "USD").trim().toUpperCase();
  const monthlyPrice = Number(formData.get("monthly_price") ?? 0);
  const annualPrice = Number(formData.get("annual_price") ?? 0);
  const usersRaw = String(formData.get("included_users") ?? "").trim();
  const productsRaw = String(formData.get("included_products") ?? "").trim();
  const includedUsers = usersRaw ? Number(usersRaw) : null;
  const includedProducts = productsRaw ? Number(productsRaw) : null;
  if (name.length < 2) return { ok: false, error: "Enter a plan name with at least two characters." };
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, error: "Enter a three-letter currency code." };
  if (![monthlyPrice, annualPrice].every((price) => Number.isFinite(price) && price >= 0)) {
    return { ok: false, error: "Plan prices must be valid non-negative amounts." };
  }
  if ([includedUsers, includedProducts].some((limit) => limit !== null && (!Number.isInteger(limit) || limit < 1))) {
    return { ok: false, error: "Usage limits must be positive whole numbers or left blank." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const code = name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!code) return { ok: false, error: "Plan name must contain at least one English letter or number." };
  const { data: plan, error } = await admin.from("platform_billing_plans").insert({
    code,
    name,
    description,
    currency,
    monthly_price: monthlyPrice,
    annual_price: annualPrice,
    included_users: includedUsers,
    included_products: includedProducts,
  }).select("id").single();
  if (error || !plan) return { ok: false, error: error?.message ?? "Could not create the billing plan." };

  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "billing.plan.created",
    summary: `Created billing plan ${name}`,
    targetType: "billing_plan",
    targetId: plan.id,
    details: { currency, monthlyPrice, annualPrice, includedUsers, includedProducts },
  });
  revalidatePath("/platform/billing");
  return { ok: true };
}

export async function updateBillingPlan(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "billing.manage")) {
    return { ok: false, error: "You do not have permission to manage billing plans." };
  }
  const id = String(formData.get("plan_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const currency = String(formData.get("currency") ?? "USD").trim().toUpperCase();
  const monthlyPrice = Number(formData.get("monthly_price") ?? 0);
  const annualPrice = Number(formData.get("annual_price") ?? 0);
  const usersRaw = String(formData.get("included_users") ?? "").trim();
  const productsRaw = String(formData.get("included_products") ?? "").trim();
  const includedUsers = usersRaw ? Number(usersRaw) : null;
  const includedProducts = productsRaw ? Number(productsRaw) : null;
  const active = String(formData.get("active") ?? "false") === "true";
  if (!id) return { ok: false, error: "Missing billing plan." };
  if (name.length < 2) return { ok: false, error: "Enter a plan name with at least two characters." };
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, error: "Enter a three-letter currency code." };
  if (![monthlyPrice, annualPrice].every((price) => Number.isFinite(price) && price >= 0)) {
    return { ok: false, error: "Plan prices must be valid non-negative amounts." };
  }
  if ([includedUsers, includedProducts].some((limit) => limit !== null && (!Number.isInteger(limit) || limit < 1))) {
    return { ok: false, error: "Usage limits must be positive whole numbers or left blank." };
  }
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { data: plan, error } = await admin.from("platform_billing_plans").update({
    name,
    description,
    currency,
    monthly_price: monthlyPrice,
    annual_price: annualPrice,
    included_users: includedUsers,
    included_products: includedProducts,
    active,
    updated_at: new Date().toISOString(),
  }).eq("id", id).select("id").maybeSingle();
  if (error || !plan) return { ok: false, error: error?.message ?? "Billing plan not found." };
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "billing.plan.updated",
    summary: `Updated billing plan ${name}`,
    targetType: "billing_plan",
    targetId: id,
    details: { active, currency, monthlyPrice, annualPrice, includedUsers, includedProducts },
  });
  revalidatePath("/platform/billing");
  return { ok: true };
}

export async function updatePlatformSubscription(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "billing.manage")) {
    return { ok: false, error: "You do not have permission to manage subscriptions." };
  }

  const organizationId = String(formData.get("organization_id") ?? "");
  const rawPlanId = String(formData.get("plan_id") ?? "");
  const planId = rawPlanId && rawPlanId !== "none" ? rawPlanId : null;
  const status = String(formData.get("status") ?? "");
  const billingInterval = String(formData.get("billing_interval") ?? "monthly");
  const periodEndRaw = String(formData.get("current_period_end") ?? "");
  const trialEndsRaw = String(formData.get("trial_ends_at") ?? "");
  const internalNotes = String(formData.get("internal_notes") ?? "").trim();
  const validStatuses = ["unconfigured", "trialing", "active", "past_due", "canceled"];
  if (!organizationId) return { ok: false, error: "Select a company." };
  if (!validStatuses.includes(status)) return { ok: false, error: "Select a valid subscription status." };
  if (billingInterval !== "monthly" && billingInterval !== "annual") {
    return { ok: false, error: "Select a valid billing interval." };
  }
  const parseDate = (value: string) => {
    if (!value) return null;
    const date = new Date(`${value}T23:59:59.000Z`);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  };
  const periodEnd = parseDate(periodEndRaw);
  const trialEndsAt = parseDate(trialEndsRaw);
  if (periodEnd === undefined || trialEndsAt === undefined) return { ok: false, error: "Enter valid subscription dates." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  if (planId) {
    const { data: plan } = await admin.from("platform_billing_plans").select("id, active").eq("id", planId).maybeSingle();
    if (!plan?.active) return { ok: false, error: "Choose an active billing plan." };
  }
  const { data: existing, error: lookupError } = await admin.from("platform_subscriptions")
    .select("started_at")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (lookupError) return { ok: false, error: lookupError.message };
  const { error } = await admin.from("platform_subscriptions").upsert({
    organization_id: organizationId,
    plan_id: planId,
    status,
    billing_interval: billingInterval,
    current_period_end: periodEnd,
    trial_ends_at: trialEndsAt,
    internal_notes: internalNotes,
    started_at: existing?.started_at ?? (status === "trialing" || status === "active" ? new Date().toISOString() : null),
    updated_by: context.userId,
    updated_at: new Date().toISOString(),
    ...(status === "canceled" ? { canceled_at: new Date().toISOString() } : { canceled_at: null }),
  });
  if (error) return { ok: false, error: error.message };
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "billing.subscription.updated",
    summary: `Updated subscription for company ${organizationId}`,
    targetType: "company",
    targetId: organizationId,
    severity: status === "past_due" || status === "canceled" ? "warning" : "info",
    details: { planId, status, billingInterval, periodEnd, trialEndsAt },
  });
  revalidatePath("/platform/billing");
  revalidatePath("/platform/companies");
  return { ok: true };
}

export async function updatePlatformSettings(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "settings.manage")) {
    return { ok: false, error: "You do not have permission to update platform settings." };
  }

  const platformName = String(formData.get("platform_name") ?? "").trim();
  const supportEmail = String(formData.get("support_email") ?? "").trim().toLowerCase();
  const allowWorkspaceSignup = String(formData.get("allow_workspace_signup") ?? "false") === "true";
  const maintenanceMode = String(formData.get("maintenance_mode") ?? "false") === "true";
  const trialDays = Number(formData.get("default_trial_days") ?? "");
  if (platformName.length < 2 || platformName.length > 80) {
    return { ok: false, error: "Platform name must be between 2 and 80 characters." };
  }
  if (supportEmail && !validEmail(supportEmail)) return { ok: false, error: "Enter a valid support email address." };
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) {
    return { ok: false, error: "Default trial must be between 0 and 365 days." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const updatedAt = new Date().toISOString();
  const values = [
    { key: "platform_name", value: platformName, description: "Name shown in platform administration.", updated_by: context.userId, updated_at: updatedAt },
    { key: "support_email", value: supportEmail, description: "Support contact shown to workspace users.", updated_by: context.userId, updated_at: updatedAt },
    { key: "allow_workspace_signup", value: allowWorkspaceSignup, description: "Allow new workspace registration.", updated_by: context.userId, updated_at: updatedAt },
    { key: "maintenance_mode", value: maintenanceMode, description: "Show a maintenance notice to workspace users.", updated_by: context.userId, updated_at: updatedAt },
    { key: "default_trial_days", value: trialDays, description: "Trial duration applied to newly created subscriptions.", updated_by: context.userId, updated_at: updatedAt },
  ];
  const { error } = await admin.from("platform_settings").upsert(values, { onConflict: "key" });
  if (error) return { ok: false, error: error.message };
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "platform.settings.updated",
    summary: "Updated platform settings",
    targetType: "settings",
    targetId: null,
    details: {
      keys: values.map((value) => value.key),
      maintenanceMode,
      allowWorkspaceSignup,
      defaultTrialDays: trialDays,
    },
  });
  revalidatePath("/settings");
  revalidatePath("/register");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateOrganizationModules(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "modules.manage")) {
    return { ok: false, error: "You do not have permission to manage business modules." };
  }
  const organizationId = String(formData.get("organization_id") ?? "");
  const selectedKeys = [...new Set(formData.getAll("module_key").map((value) => String(value)))];
  const selectedInventoryFeatures = [...new Set(formData.getAll("inventory_feature_key").map((value) => String(value)))];
  if (!organizationId) return { ok: false, error: "Select a company." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { data: catalogModules, error: moduleError } = await admin.from("platform_modules")
    .select("module_key, available");
  if (moduleError) return { ok: false, error: moduleError.message };
  const { data: currentRows, error: currentError } = await admin.from("organization_modules")
    .select("module_key, enabled, configuration")
    .eq("organization_id", organizationId);
  if (currentError) return { ok: false, error: currentError.message };
  const modulesByKey = new Map((catalogModules ?? []).map((module) => [module.module_key, module] as const));
  const currentByKey = new Map((currentRows ?? []).map((row) => [row.module_key, row] as const));
  if (selectedKeys.some((key) => {
    const module = modulesByKey.get(key);
    const current = currentByKey.get(key);
    return !module || (!module.available && !current?.enabled);
  })) {
    return { ok: false, error: "One or more selected modules are unavailable for new workspace assignments." };
  }
  if (selectedInventoryFeatures.some((key) => !isInventoryFeatureKey(key))) {
    return { ok: false, error: "One or more Inventory features are invalid." };
  }
  const selected = new Set(selectedKeys);
  const [featureCatalogCheck, featureAssignmentCheck] = await Promise.all([
    admin.from("platform_module_features").select("feature_key").eq("module_key", "inventory_management"),
    admin.from("organization_module_features").select("feature_key").eq("organization_id", organizationId).limit(1),
  ]);
  const isMissingFeatureTable = (error: { code?: string } | null) =>
    error?.code === "42P01" || error?.code === "PGRST205";
  const featureTableMissing = isMissingFeatureTable(featureCatalogCheck.error)
    || isMissingFeatureTable(featureAssignmentCheck.error);
  if ((featureCatalogCheck.error && !isMissingFeatureTable(featureCatalogCheck.error))
    || (featureAssignmentCheck.error && !isMissingFeatureTable(featureAssignmentCheck.error))) {
    return { ok: false, error: "Could not check Inventory feature assignments." };
  }
  if (featureTableMissing && selectedInventoryFeatures.length) {
    return { ok: false, error: "Apply the Inventory feature migration before assigning Inventory features." };
  }
  if (!featureTableMissing) {
    const catalogKeys = new Set((featureCatalogCheck.data ?? []).map((feature) => feature.feature_key));
    if (INVENTORY_FEATURES.some((feature) => !catalogKeys.has(feature.key))) {
      return { ok: false, error: "The Inventory feature catalog migration is incomplete. Apply the pending migration and retry." };
    }
  }
  const updates = [...modulesByKey.values()].map((module) => ({
    module_key: module.module_key,
    organization_id: organizationId,
    enabled: selected.has(module.module_key),
    source: "admin_override",
    configuration: currentByKey.get(module.module_key)?.configuration ?? {},
    assigned_by: context.userId,
    updated_at: new Date().toISOString(),
  }));
  if (updates.length) {
    const { error } = await admin.from("organization_modules").upsert(updates, { onConflict: "organization_id,module_key" });
    if (error) return { ok: false, error: error.message };
  }
  const enabledInventoryFeatures = new Set(selectedInventoryFeatures);
  if (!featureTableMissing) {
    const featureRows = INVENTORY_FEATURES.map((feature) => ({
      organization_id: organizationId,
      module_key: "inventory_management",
      feature_key: feature.key,
      enabled: enabledInventoryFeatures.has(feature.key),
      assigned_by: context.userId,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await admin.from("organization_module_features").upsert(featureRows, {
      onConflict: "organization_id,module_key,feature_key",
    });
    if (error) return { ok: false, error: error.message };
  }
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "company.modules.updated",
    summary: `Updated business modules for company ${organizationId}`,
    targetType: "company",
    targetId: organizationId,
    details: {
      enabledModules: selectedKeys,
      enabledInventoryFeatures: selectedInventoryFeatures,
    },
  });
  revalidatePath("/platform/modules");
  revalidatePath("/platform/companies");
  return { ok: true };
}

export async function updateOrganizationInventoryFeatures(input: {
  organizationId: string;
  featureKeys: string[];
}): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "modules.manage")) {
    return { ok: false, error: "You do not have permission to manage Inventory features." };
  }
  if (!input || typeof input.organizationId !== "string" || !input.organizationId.trim()) {
    return { ok: false, error: "Select a company." };
  }
  if (!Array.isArray(input.featureKeys) || input.featureKeys.some((key) => typeof key !== "string" || !isInventoryFeatureKey(key))) {
    return { ok: false, error: "One or more Inventory features are invalid." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const organizationId = input.organizationId.trim();
  const { data: organization, error: organizationError } = await admin
    .from("organizations").select("id").eq("id", organizationId).maybeSingle();
  if (organizationError || !organization) return { ok: false, error: "Company not found." };
  const { data: catalog, error: catalogError } = await admin
    .from("platform_module_features").select("feature_key").eq("module_key", "inventory_management");
  if (catalogError) return { ok: false, error: "Could not load the Inventory feature catalog." };
  const catalogKeys = new Set((catalog ?? []).map((row) => row.feature_key));
  if (INVENTORY_FEATURES.some((feature) => !catalogKeys.has(feature.key))) {
    return { ok: false, error: "The Inventory feature catalog migration is incomplete. Apply the pending migration and retry." };
  }

  const enabled = new Set(input.featureKeys);
  const { error } = await admin.from("organization_module_features").upsert(
    INVENTORY_FEATURES.map((feature) => ({
      organization_id: organizationId,
      module_key: "inventory_management",
      feature_key: feature.key,
      enabled: enabled.has(feature.key),
      assigned_by: context.userId,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "organization_id,module_key,feature_key" },
  );
  if (error) return { ok: false, error: error.message };
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "company.inventory_features.updated",
    summary: `Updated Inventory features for company ${organizationId}`,
    targetType: "company",
    targetId: organizationId,
    details: { enabledInventoryFeatures: [...enabled] },
  });
  revalidatePath("/platform/modules");
  revalidatePath("/platform/companies");
  return { ok: true };
}

/** Updates global marketplace availability and the default for new companies. */
export async function updatePlatformModuleCatalog(input: {
  moduleKey: string;
  available: boolean;
  defaultEnabled: boolean;
}): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "modules.manage")) {
    return { ok: false, error: "You do not have permission to manage the business module catalog." };
  }
  if (!input || typeof input.moduleKey !== "string" || !input.moduleKey.trim()) {
    return { ok: false, error: "Select a valid business module." };
  }
  const moduleKey = input.moduleKey.trim();
  if (typeof input.available !== "boolean" || typeof input.defaultEnabled !== "boolean") {
    return { ok: false, error: "Module availability settings are invalid." };
  }
  if (input.defaultEnabled && !input.available) {
    return { ok: false, error: "An unavailable module cannot be enabled by default." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { data: current, error: readError } = await admin
    .from("platform_modules")
    .select("module_key, name, available, default_enabled")
    .eq("module_key", moduleKey)
    .maybeSingle();
  if (readError) return { ok: false, error: "Could not load this module's catalog settings." };
  if (!current) return { ok: false, error: "This module is not in the SANTRACK catalog." };

  const defaultEnabled = input.available && input.defaultEnabled;
  const { error: updateError } = await admin
    .from("platform_modules")
    .update({ available: input.available, default_enabled: defaultEnabled })
    .eq("module_key", moduleKey);
  if (updateError) return { ok: false, error: "Could not save module marketplace settings." };

  if (current.available !== input.available || current.default_enabled !== defaultEnabled) {
    await recordPlatformAudit(admin, {
      actorUserId: context.userId,
      action: "module.catalog.updated",
      summary: `Updated marketplace settings for ${current.name}`,
      targetType: "platform_module",
      targetId: current.module_key,
      details: {
        before: { available: current.available, defaultEnabled: current.default_enabled },
        after: { available: input.available, defaultEnabled },
      },
    });
  }

  revalidatePath("/platform/modules");
  revalidatePath("/platform");
  revalidatePath("/platform/companies");
  return { ok: true };
}

export async function createPlatformSupportTicket(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.manage")) {
    return { ok: false, error: "You do not have permission to manage support tickets." };
  }
  const organizationId = String(formData.get("organization_id") ?? "");
  const subject = String(formData.get("subject") ?? "").trim();
  const requesterName = String(formData.get("requester_name") ?? "").trim();
  const requesterEmail = String(formData.get("requester_email") ?? "").trim().toLowerCase();
  const category = String(formData.get("category") ?? "general");
  const priority = String(formData.get("priority") ?? "normal");
  const initialNote = String(formData.get("initial_note") ?? "").trim();
  if (!organizationId) return { ok: false, error: "Select a company for this support case." };
  if (subject.length < 4 || subject.length > 160) return { ok: false, error: "Subject must be between 4 and 160 characters." };
  if (!requesterName) return { ok: false, error: "Enter the requester name." };
  if (requesterEmail && !validEmail(requesterEmail)) return { ok: false, error: "Enter a valid requester email." };
  if (initialNote.length < 10 || initialNote.length > 5000) return { ok: false, error: "Add a case note between 10 and 5,000 characters." };
  if (!["general", "billing", "technical", "account", "security"].includes(category)) return { ok: false, error: "Select a valid support category." };
  if (!["low", "normal", "high", "urgent"].includes(priority)) return { ok: false, error: "Select a valid priority." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { data: ticket, error } = await admin.from("platform_support_tickets").insert({
    organization_id: organizationId,
    subject,
    requester_name: requesterName,
    requester_email: requesterEmail,
    category,
    priority,
    assigned_to: context.userId,
    created_by: context.userId,
  }).select("id").single();
  if (error || !ticket) return { ok: false, error: error?.message ?? "Could not create the support case." };
  const { error: messageError } = await admin.from("platform_support_messages").insert({
    ticket_id: ticket.id,
    author_user_id: context.userId,
    body: initialNote,
    is_internal: true,
  });
  if (messageError) {
    await admin.from("platform_support_tickets").delete().eq("id", ticket.id);
    return { ok: false, error: "Could not save the initial internal note." };
  }
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "support.ticket.created",
    summary: `Created support case for company ${organizationId}`,
    targetType: "support_ticket",
    targetId: ticket.id,
    details: { category, priority },
  });
  revalidatePath("/platform/support");
  return { ok: true };
}

export async function updatePlatformSupportTicket(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.manage")) {
    return { ok: false, error: "You do not have permission to manage support tickets." };
  }
  const id = String(formData.get("ticket_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const priority = String(formData.get("priority") ?? "");
  const assignment = String(formData.get("assignment") ?? "keep");
  if (!id) return { ok: false, error: "Missing support ticket." };
  if (!["open", "in_progress", "waiting", "closed"].includes(status)) return { ok: false, error: "Select a valid ticket status." };
  if (!["low", "normal", "high", "urgent"].includes(priority)) return { ok: false, error: "Select a valid priority." };
  if (!["keep", "self", "none"].includes(assignment)) return { ok: false, error: "Select a valid assignment." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const update: {
    status: string;
    priority: string;
    updated_at: string;
    assigned_to?: string | null;
  } = { status, priority, updated_at: new Date().toISOString() };
  if (assignment !== "keep") update.assigned_to = assignment === "self" ? context.userId : null;
  const { data: ticket, error } = await admin.from("platform_support_tickets").update(update).eq("id", id).select("id").maybeSingle();
  if (error || !ticket) return { ok: false, error: error?.message ?? "Support case not found." };
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "support.ticket.updated",
    summary: `Updated support case ${id}`,
    targetType: "support_ticket",
    targetId: id,
    details: { status, priority, assignment },
  });
  revalidatePath("/platform/support");
  revalidatePath(`/platform/support/${id}`);
  return { ok: true };
}

export async function addPlatformSupportNote(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.manage")) {
    return { ok: false, error: "You do not have permission to manage support tickets." };
  }
  const id = String(formData.get("ticket_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!id) return { ok: false, error: "Missing support ticket." };
  if (body.length < 3 || body.length > 5000) return { ok: false, error: "Internal note must be between 3 and 5,000 characters." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };
  const { error } = await admin.from("platform_support_messages").insert({
    ticket_id: id,
    author_user_id: context.userId,
    body,
    is_internal: true,
  });
  if (error) return { ok: false, error: error.message };
  await admin.from("platform_support_tickets").update({ updated_at: new Date().toISOString() }).eq("id", id);
  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: "support.ticket.note_added",
    summary: `Added an internal note to support case ${id}`,
    targetType: "support_ticket",
    targetId: id,
  });
  revalidatePath("/platform/support");
  revalidatePath(`/platform/support/${id}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Platform admin suspends / reactivates a company (blocks/unblocks its users).
// ---------------------------------------------------------------------------
export async function setCompanyActive(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.status.update")) {
    return { ok: false, error: "You do not have permission to change company status." };
  }

  const orgId = String(formData.get("org_id") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  if (!orgId) return { ok: false, error: "Missing company." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };

  const { error } = await admin.from("organizations").update({ is_active: active }).eq("id", orgId);
  if (error) return { ok: false, error: error.message };

  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: active ? "company.reactivated" : "company.suspended",
    summary: `${active ? "Reactivated" : "Suspended"} company ${orgId}`,
    targetType: "company",
    targetId: orgId,
    severity: active ? "info" : "warning",
    details: { active },
  });

  revalidatePath("/platform");
  revalidatePath("/platform/companies");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Platform super-admin grants or removes a platform role on another user.
// ---------------------------------------------------------------------------
export async function setPlatformRole(formData: FormData): Promise<ActionResult> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "platform_admins.manage")) {
    return { ok: false, error: "You do not have permission to manage platform admins." };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "") as PlatformRole;
  const enabled = String(formData.get("enabled") ?? "true") === "true";
  if (!validEmail(email)) return { ok: false, error: "Enter a valid email address." };
  if (!fullName || fullName.length > 120) return { ok: false, error: "Enter a name under 120 characters." };
  if (!PLATFORM_ROLES.includes(role)) return { ok: false, error: "Pick a valid platform role." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: MISSING_KEY };

  let target = null as Awaited<ReturnType<typeof admin.auth.admin.getUserById>>["data"]["user"];
  for (let page = 1; page <= 100; page += 1) {
    const { data: list, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (listError) return { ok: false, error: "Could not check whether this email already has an account." };
    target = list.users.find((user) => (user.email ?? "").toLowerCase() === email) ?? null;
    if (target || list.users.length < 1000) break;
  }

  let invited = false;
  if (!target && !enabled) return { ok: false, error: "No account with that email is available to update." };
  if (!target) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3003";
    const { data, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo: `${siteUrl}/auth/confirm?next=/auth/setup-account`,
    });
    if (inviteError || !data.user) {
      return { ok: false, error: inviteError?.message ?? "Could not send the account invitation." };
    }
    target = data.user;
    invited = true;
  }

  if (!enabled && role === "super_admin") {
    const { error: legacyFlagError } = await admin
      .from("profiles")
      .update({ is_platform_admin: false })
      .eq("id", target.id);
    if (legacyFlagError) return { ok: false, error: legacyFlagError.message };
  }

  const { error } = enabled
    ? await admin.from("platform_admin_memberships").upsert(
        { user_id: target.id, role, granted_by: context.userId },
        { onConflict: "user_id,role" },
      )
    : await admin.from("platform_admin_memberships").delete().eq("user_id", target.id).eq("role", role);
  if (error) {
    return {
      ok: false,
      error: invited
        ? "The invitation was sent, but the role could not be assigned. Retry with the same email to finish access setup."
        : error.message,
    };
  }

  await recordPlatformAudit(admin, {
    actorUserId: context.userId,
    action: enabled ? "platform.role.granted" : "platform.role.revoked",
    summary: `${enabled ? "Granted" : "Revoked"} ${role} role for ${email}`,
    targetType: "platform_user",
    targetId: target.id,
    severity: role === "super_admin" ? "warning" : "info",
    details: { role, enabled },
  });

  revalidatePath("/platform");
  revalidatePath("/settings");
  return { ok: true, message: invited ? "Invitation sent. They can set a password from the email to access SANTRACK." : "Administrator role assigned." };
}
