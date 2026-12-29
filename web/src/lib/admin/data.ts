import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { USER_ID_HEADER } from "@/lib/supabase/constants";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasPlatformPermission, PLATFORM_ROLES, type PlatformRole } from "@/lib/admin/permissions";

/**
 * Resolves the current user id and platform role memberships from request context.
 * are a platform admin. Cached per request. Defensive: if the is_platform_admin
 * column doesn't exist yet (migration not applied) or any query fails, returns
 * isPlatformAdmin=false rather than throwing Ã¢â‚¬â€ so the app degrades gracefully.
 */
export const getPlatformContext = cache(
  async (): Promise<{
    userId: string | null;
    isPlatformAdmin: boolean;
    isPlatformSuperAdmin: boolean;
    roles: PlatformRole[];
  }> => {
    try {
      const userId = (await headers()).get(USER_ID_HEADER);
      if (!userId) return { userId: null, isPlatformAdmin: false, isPlatformSuperAdmin: false, roles: [] };

      // Untyped read Ã¢â‚¬â€ the column may not be in generated types yet.
      const sb = (await createClient()) as unknown as SupabaseClient;
      const { data, error } = await sb
        .from("profiles")
        .select("is_platform_admin")
        .eq("id", userId)
        .maybeSingle();
      if (error) return { userId, isPlatformAdmin: false, isPlatformSuperAdmin: false, roles: [] };
      const legacySuperAdmin = !!(data as { is_platform_admin?: boolean } | null)?.is_platform_admin;
      const { data: roleRows, error: rolesError } = await sb
        .from("platform_admin_memberships")
        .select("role")
        .eq("user_id", userId);
      const assignedRoles = rolesError
        ? []
        : ((roleRows ?? []) as { role: string }[])
            .map((row) => row.role)
            .filter((role): role is PlatformRole => PLATFORM_ROLES.includes(role as PlatformRole));
      const roles = Array.from(new Set<PlatformRole>([
        ...(legacySuperAdmin ? ["super_admin" as const] : []),
        ...assignedRoles,
      ]));
      return {
        userId,
        isPlatformAdmin: roles.length > 0,
        isPlatformSuperAdmin: roles.includes("super_admin"),
        roles,
      };
    } catch {
      return { userId: null, isPlatformAdmin: false, isPlatformSuperAdmin: false, roles: [] };
    }
  },
);

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export type CompanyRow = {
  id: string;
  name: string;
  currency: string;
  createdAt: string;
  members: number;
  owner: string;
  active: boolean;
};

/**
 * Lists every company (organization) on the platform with its owner and member
 * count. Platform-admin only Ã¢â‚¬â€ the caller (page) must gate on getPlatformContext.
 * Uses the service-role client to see across tenants.
 */
export async function getCompanies(): Promise<CompanyRow[]> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.read")) return [];

  const admin = createAdminClient();
  if (!admin) return [];

  const [orgsRes, membersRes, profilesRes] = await Promise.all([
    admin.from("organizations").select("id, name, currency, created_at, is_active").order("created_at", { ascending: false }),
    admin.from("organization_members").select("organization_id, user_id, role"),
    admin.from("profiles").select("id, full_name"),
  ]);

  const queryError = orgsRes.error ?? membersRes.error ?? profilesRes.error;
  if (queryError) throw new Error("Could not load platform companies.", { cause: queryError });

  const orgs = (orgsRes.data ?? []) as { id: string; name: string; currency: string; created_at: string; is_active: boolean }[];
  const members = (membersRes.data ?? []) as { organization_id: string; user_id: string; role: string }[];
  const names = new Map((((profilesRes.data ?? []) as { id: string; full_name: string | null }[])).map((p) => [p.id, p.full_name ?? "Ã¢â‚¬â€"] as const));

  return orgs.map((o) => {
    const mine = members.filter((m) => m.organization_id === o.id);
    const owner = mine.find((m) => m.role === "owner");
    return {
      id: o.id,
      name: o.name,
      currency: o.currency,
      createdAt: fmtDate(o.created_at),
      members: mine.length,
      owner: owner ? names.get(owner.user_id) ?? "Ã¢â‚¬â€" : "Ã¢â‚¬â€",
      active: o.is_active,
    };
  });
}

export type CompanyDetail = {
  id: string;
  name: string;
  currency: string;
  active: boolean;
  createdAt: string;
  taxRate: number;
  timezone: string;
  owners: { userId: string; name: string; email: string }[] | null;
  subscription: {
    planName: string | null;
    status: string;
    interval: string;
    periodEnd: string | null;
    trialEndsAt: string | null;
  } | null;
  enabledModules: { key: string; name: string }[] | null;
  openSupportCases: number | null;
};

export type PlatformAdminRow = {
  userId: string;
  name: string;
  email: string;
  roles: PlatformRole[];
};

export type PlatformAuditRow = {
  id: string;
  organizationId: string;
  company: string;
  user: string;
  action: string;
  severity: "info" | "warning" | "critical";
  ipAddress: string | null;
  createdAt: string;
};

export type PlatformBillingPlan = {
  id: string;
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  includedUsers: number | null;
  includedProducts: number | null;
  active: boolean;
};

export type PlatformSubscriptionRow = {
  organizationId: string;
  company: string;
  companyActive: boolean;
  companyCurrency: string;
  planId: string | null;
  planName: string | null;
  planPrice: number | null;
  planCurrency: string | null;
  billingInterval: "monthly" | "annual";
  status: "unconfigured" | "trialing" | "active" | "past_due" | "canceled";
  periodEnd: string | null;
  trialEndsAt: string | null;
  internalNotes: string;
  updatedAt: string;
};

export type PlatformSettings = {
  platformName: string;
  supportEmail: string;
  allowWorkspaceSignup: boolean;
  maintenanceMode: boolean;
  defaultTrialDays: number;
};

export type PlatformModule = {
  key: string;
  name: string;
  description: string;
  category: string;
  defaultEnabled: boolean;
  available: boolean;
  sortOrder: number;
};
export type PlatformModuleCompany = {
  organizationId: string;
  company: string;
  companyActive: boolean;
  enabledModules: string[];
};

export async function getPlatformModuleData(): Promise<{
  modules: PlatformModule[];
  companies: PlatformModuleCompany[];
}> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "modules.read")) return { modules: [], companies: [] };
  const admin = createAdminClient();
  if (!admin) return { modules: [], companies: [] };
  const [moduleResult, organizationResult, assignmentResult] = await Promise.all([
    admin.from("platform_modules").select("*").order("sort_order"),
    admin.from("organizations").select("id, name, is_active").order("name"),
    admin.from("organization_modules").select("organization_id, module_key, enabled"),
  ]);
  const error = moduleResult.error ?? organizationResult.error ?? assignmentResult.error;
  if (error) throw new Error("Could not load module assignments.", { cause: error });
  const modules = (moduleResult.data ?? []).map((module) => ({
    key: module.module_key,
    name: module.name,
    description: module.description,
    category: module.category,
    defaultEnabled: module.default_enabled,
    available: module.available,
    sortOrder: module.sort_order,
  }));
  const explicitAssignments = new Map<string, Map<string, boolean>>();
  for (const assignment of assignmentResult.data ?? []) {
    const assignments = explicitAssignments.get(assignment.organization_id) ?? new Map<string, boolean>();
    assignments.set(assignment.module_key, assignment.enabled);
    explicitAssignments.set(assignment.organization_id, assignments);
  }
  const companies = (organizationResult.data ?? []).map((organization) => {
    const assignments = explicitAssignments.get(organization.id);
    return {
      organizationId: organization.id,
      company: organization.name,
      companyActive: organization.is_active,
      enabledModules: modules.filter((module) => module.available && (assignments?.get(module.key) ?? module.defaultEnabled)).map((module) => module.key),
    };
  });
  return { modules, companies };
}

export type PlatformSupportStatus = "open" | "in_progress" | "waiting" | "closed";
export type PlatformSupportPriority = "low" | "normal" | "high" | "urgent";
export type PlatformSupportTicketRow = {
  id: string;
  organizationId: string;
  company: string;
  subject: string;
  requesterName: string;
  requesterEmail: string;
  category: string;
  status: PlatformSupportStatus;
  priority: PlatformSupportPriority;
  assignedTo: string | null;
  assigneeName: string | null;
  createdAt: string;
  updatedAt: string;
  latestNote: string | null;
};
export type PlatformSupportMessage = {
  id: string;
  author: string;
  body: string;
  createdAt: string;
};
export type PlatformSupportTicketDetail = PlatformSupportTicketRow & { messages: PlatformSupportMessage[] };
export type PlatformSupportCompanyOption = { id: string; name: string };

export async function getPlatformSupportCompanies(): Promise<PlatformSupportCompanyOption[]> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.manage")) return [];
  const admin = createAdminClient();
  if (!admin) return [];
  const { data, error } = await admin.from("organizations").select("id, name").order("name");
  if (error) throw new Error("Could not load companies for support cases.", { cause: error });
  return data ?? [];
}

export async function getPlatformSupportQueue(): Promise<PlatformSupportTicketRow[]> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.read")) return [];
  const admin = createAdminClient();
  if (!admin) return [];
  const { data: ticketRows, error } = await admin.from("platform_support_tickets")
    .select("*").order("updated_at", { ascending: false }).limit(200);
  if (error) throw new Error("Could not load the platform support queue.", { cause: error });
  const tickets = ticketRows ?? [];
  if (!tickets.length) return [];
  const organizationIds = [...new Set(tickets.map((ticket) => ticket.organization_id))];
  const userIds = [...new Set(tickets.flatMap((ticket) => ticket.assigned_to ? [ticket.assigned_to] : []))];
  const ticketIds = tickets.map((ticket) => ticket.id);
  const [organizations, profiles, messages] = await Promise.all([
    admin.from("organizations").select("id, name").in("id", organizationIds),
    userIds.length ? admin.from("profiles").select("id, full_name").in("id", userIds) : Promise.resolve({ data: [], error: null }),
    admin.from("platform_support_messages").select("ticket_id, body, created_at").in("ticket_id", ticketIds).order("created_at", { ascending: false }).limit(1000),
  ]);
  const lookupError = organizations.error ?? profiles.error ?? messages.error;
  if (lookupError) throw new Error("Could not load support ticket details.", { cause: lookupError });
  const companyMap = new Map((organizations.data ?? []).map((organization) => [organization.id, organization.name] as const));
  const profileMap = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.full_name?.trim() || "Platform agent"] as const));
  const latestNoteByTicket = new Map<string, string>();
  for (const message of messages.data ?? []) {
    if (!latestNoteByTicket.has(message.ticket_id)) latestNoteByTicket.set(message.ticket_id, message.body);
  }
  return tickets.map((ticket) => ({
    id: ticket.id,
    organizationId: ticket.organization_id,
    company: companyMap.get(ticket.organization_id) ?? "Unknown company",
    subject: ticket.subject,
    requesterName: ticket.requester_name,
    requesterEmail: ticket.requester_email,
    category: ticket.category,
    status: ticket.status as PlatformSupportStatus,
    priority: ticket.priority as PlatformSupportPriority,
    assignedTo: ticket.assigned_to,
    assigneeName: ticket.assigned_to ? profileMap.get(ticket.assigned_to) ?? "Platform agent" : null,
    createdAt: ticket.created_at,
    updatedAt: ticket.updated_at,
    latestNote: latestNoteByTicket.get(ticket.id) ?? null,
  }));
}

export async function getPlatformSupportTicket(id: string): Promise<PlatformSupportTicketDetail | null> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.read")) return null;
  const admin = createAdminClient();
  if (!admin) return null;
  const { data: ticket, error } = await admin.from("platform_support_tickets").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the support ticket.", { cause: error });
  if (!ticket) return null;
  const [organization, messageRows] = await Promise.all([
    admin.from("organizations").select("name").eq("id", ticket.organization_id).maybeSingle(),
    admin.from("platform_support_messages").select("id, author_user_id, body, created_at").eq("ticket_id", id).order("created_at", { ascending: true }),
  ]);
  if (organization.error || messageRows.error) throw new Error("Could not load the support conversation.", { cause: organization.error ?? messageRows.error });
  const authorIds = [...new Set([
    ...(ticket.assigned_to ? [ticket.assigned_to] : []),
    ...(messageRows.data ?? []).flatMap((message) => message.author_user_id ? [message.author_user_id] : []),
  ])];
  const profiles = authorIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", authorIds)
    : { data: [], error: null };
  if (profiles.error) throw new Error("Could not load support authors.", { cause: profiles.error });
  const profileMap = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.full_name?.trim() || "Platform agent"] as const));
  return {
    id: ticket.id,
    organizationId: ticket.organization_id,
    company: organization.data?.name ?? "Unknown company",
    subject: ticket.subject,
    requesterName: ticket.requester_name,
    requesterEmail: ticket.requester_email,
    category: ticket.category,
    status: ticket.status as PlatformSupportStatus,
    priority: ticket.priority as PlatformSupportPriority,
    assignedTo: ticket.assigned_to,
    assigneeName: ticket.assigned_to ? profileMap.get(ticket.assigned_to) ?? "Platform agent" : null,
    createdAt: ticket.created_at,
    updatedAt: ticket.updated_at,
    latestNote: null,
    messages: (messageRows.data ?? []).map((message) => ({
      id: message.id,
      author: message.author_user_id ? profileMap.get(message.author_user_id) ?? "Platform agent" : "System",
      body: message.body,
      createdAt: message.created_at,
    })),
  };
}

export async function getPlatformRuntimeSettings(): Promise<Pick<PlatformSettings, "platformName" | "supportEmail" | "allowWorkspaceSignup" | "maintenanceMode">> {
  const defaults = {
    platformName: "SANTRACK",
    supportEmail: "",
    allowWorkspaceSignup: true,
    maintenanceMode: false,
  };
  const admin = createAdminClient();
  if (!admin) return defaults;
  const { data, error } = await admin.from("platform_settings").select("key, value");
  if (error) return defaults;
  const values = new Map((data ?? []).map((row) => [row.key, row.value] as const));
  const name = values.get("platform_name");
  const supportEmail = values.get("support_email");
  const allowSignup = values.get("allow_workspace_signup");
  const maintenance = values.get("maintenance_mode");
  return {
    platformName: typeof name === "string" && name.trim() ? name : defaults.platformName,
    supportEmail: typeof supportEmail === "string" ? supportEmail : defaults.supportEmail,
    allowWorkspaceSignup: typeof allowSignup === "boolean" ? allowSignup : defaults.allowWorkspaceSignup,
    maintenanceMode: typeof maintenance === "boolean" ? maintenance : defaults.maintenanceMode,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "settings.manage")) {
    throw new Error("You do not have permission to manage platform settings.");
  }
  const defaults: PlatformSettings = { ...await getPlatformRuntimeSettings(), defaultTrialDays: 14 };
  const admin = createAdminClient();
  if (!admin) return defaults;
  const { data, error } = await admin.from("platform_settings").select("key, value");
  if (error) throw new Error("Could not load platform settings.", { cause: error });
  const values = new Map((data ?? []).map((row) => [row.key, row.value] as const));
  const getString = (key: string, fallback: string) => {
    const value = values.get(key);
    return typeof value === "string" ? value : fallback;
  };
  const getBoolean = (key: string, fallback: boolean) => {
    const value = values.get(key);
    return typeof value === "boolean" ? value : fallback;
  };
  const trialDays = Number(values.get("default_trial_days") ?? defaults.defaultTrialDays);
  return {
    platformName: getString("platform_name", defaults.platformName),
    supportEmail: getString("support_email", defaults.supportEmail),
    allowWorkspaceSignup: getBoolean("allow_workspace_signup", defaults.allowWorkspaceSignup),
    maintenanceMode: getBoolean("maintenance_mode", defaults.maintenanceMode),
    defaultTrialDays: Number.isInteger(trialDays) && trialDays >= 0 && trialDays <= 365
      ? trialDays
      : defaults.defaultTrialDays,
  };
}

export async function getPlatformBillingData(): Promise<{
  plans: PlatformBillingPlan[];
  subscriptions: PlatformSubscriptionRow[];
}> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "billing.read")) return { plans: [], subscriptions: [] };

  const admin = createAdminClient();
  if (!admin) return { plans: [], subscriptions: [] };

  const [plansResult, subscriptionsResult, organizationsResult] = await Promise.all([
    admin.from("platform_billing_plans").select("*").order("created_at", { ascending: false }),
    admin.from("platform_subscriptions").select("*").order("updated_at", { ascending: false }),
    admin.from("organizations").select("id, name, currency, is_active"),
  ]);
  const queryError = plansResult.error ?? subscriptionsResult.error ?? organizationsResult.error;
  if (queryError) throw new Error("Could not load billing data.", { cause: queryError });

  const plans = (plansResult.data ?? []).map((plan) => ({
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    monthlyPrice: Number(plan.monthly_price),
    annualPrice: Number(plan.annual_price),
    currency: plan.currency,
    includedUsers: plan.included_users,
    includedProducts: plan.included_products,
    active: plan.active,
  }));
  const planMap = new Map(plans.map((plan) => [plan.id, plan.name] as const));
  const planDetails = new Map(plans.map((plan) => [plan.id, plan] as const));
  const organizationMap = new Map((organizationsResult.data ?? []).map((organization) => [
    organization.id,
    { name: organization.name, currency: organization.currency, active: organization.is_active },
  ] as const));
  const subscriptionMap = new Map((subscriptionsResult.data ?? []).map((subscription) => [subscription.organization_id, subscription] as const));
  const subscriptions = [...organizationMap.entries()].map(([organizationId, company]) => {
    const subscription = subscriptionMap.get(organizationId);
    const planId = subscription?.plan_id ?? null;
    const billingInterval = (subscription?.billing_interval ?? "monthly") as "monthly" | "annual";
    return {
      organizationId,
      company: company.name,
      companyActive: company.active,
      companyCurrency: company.currency,
      planId,
      planName: planId ? planMap.get(planId) ?? null : null,
      planPrice: planId
        ? (billingInterval === "annual"
          ? planDetails.get(planId)?.annualPrice ?? null
          : planDetails.get(planId)?.monthlyPrice ?? null)
        : null,
      planCurrency: planId ? planDetails.get(planId)?.currency ?? null : null,
      billingInterval,
      status: (subscription?.status ?? "unconfigured") as PlatformSubscriptionRow["status"],
      periodEnd: subscription?.current_period_end ?? null,
      trialEndsAt: subscription?.trial_ends_at ?? null,
      internalNotes: subscription?.internal_notes ?? "",
      updatedAt: subscription?.updated_at ?? "",
    };
  }).sort((a, b) => a.company.localeCompare(b.company));
  return { plans, subscriptions };
}

/** Reads the latest audit events across all workspaces for platform auditors. */
export async function getPlatformAuditLogs(limit = 100): Promise<PlatformAuditRow[]> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "audit_logs.read")) return [];

  const admin = createAdminClient();
  if (!admin) return [];

  const { data: eventRows, error: eventsError } = await admin
    .from("audit_logs")
    .select("id, organization_id, user_id, action, severity, ip_address, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (eventsError) throw new Error("Could not load platform audit events.", { cause: eventsError });

  const { data: platformEventRows, error: platformEventsError } = await admin
    .from("platform_audit_logs")
    .select("id, actor_user_id, action, summary, target_type, target_id, severity, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (platformEventsError) throw new Error("Could not load platform audit events.", { cause: platformEventsError });

  const events = (eventRows ?? []) as {
    id: string;
    organization_id: string;
    user_id: string | null;
    action: string;
    severity: "info" | "warning" | "critical";
    ip_address: string | null;
    created_at: string;
  }[];
  const platformEvents = (platformEventRows ?? []) as {
    id: string;
    actor_user_id: string | null;
    action: string;
    summary: string;
    target_type: string;
    target_id: string | null;
    severity: "info" | "warning" | "critical";
    created_at: string;
  }[];
  const organizationIds = [...new Set([
    ...events.map((event) => event.organization_id),
    ...platformEvents.flatMap((event) => event.target_type === "company" && event.target_id ? [event.target_id] : []),
  ])];
  const userIds = [...new Set([
    ...events.flatMap((event) => event.user_id ? [event.user_id] : []),
    ...platformEvents.flatMap((event) => event.actor_user_id ? [event.actor_user_id] : []),
  ])];
  const [organizations, profiles] = await Promise.all([
    organizationIds.length
      ? admin.from("organizations").select("id, name").in("id", organizationIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? admin.from("profiles").select("id, full_name").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const lookupError = organizations.error ?? profiles.error;
  if (lookupError) throw new Error("Could not load platform audit details.", { cause: lookupError });

  const companyNames = new Map((organizations.data ?? []).map((row) => [row.id, row.name] as const));
  const userNames = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name?.trim() || "User"] as const));
  return [
    ...events.map((event) => ({
      id: `workspace-${event.id}`,
      organizationId: event.organization_id,
      company: companyNames.get(event.organization_id) ?? "Unknown company",
      user: event.user_id ? userNames.get(event.user_id) ?? "User" : "System",
      action: event.action,
      severity: event.severity,
      ipAddress: event.ip_address,
      createdAt: new Date(event.created_at).toISOString(),
    })),
    ...platformEvents.map((event) => ({
      id: `platform-${event.id}`,
      organizationId: event.target_type === "company" ? event.target_id ?? "" : "",
      company: event.target_type === "company" && event.target_id
        ? companyNames.get(event.target_id) ?? "Unknown company"
        : "Platform",
      user: event.actor_user_id ? userNames.get(event.actor_user_id) ?? "User" : "System",
      action: event.summary,
      severity: event.severity,
      ipAddress: null,
      createdAt: new Date(event.created_at).toISOString(),
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** Lists platform role assignments for users who may review admin access. */
export async function getPlatformAdmins(): Promise<PlatformAdminRow[]> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "platform_admins.read")) return [];

  const admin = createAdminClient();
  if (!admin) return [];

  const { data: membershipRows, error: membershipError } = await admin
    .from("platform_admin_memberships")
    .select("user_id, role");
  if (membershipError) throw new Error("Could not load platform admin roles.", { cause: membershipError });

  const memberships = (membershipRows ?? []) as { user_id: string; role: string }[];
  const validMemberships = memberships.filter((row) => PLATFORM_ROLES.includes(row.role as PlatformRole));
  const membershipIds = [...new Set(validMemberships.map((row) => row.user_id))];
  const [legacyProfiles, memberProfiles] = await Promise.all([
    admin.from("profiles").select("id, full_name").eq("is_platform_admin", true),
    membershipIds.length
      ? admin.from("profiles").select("id, full_name").in("id", membershipIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const profileError = legacyProfiles.error ?? memberProfiles.error;
  if (profileError) throw new Error("Could not load platform admin profiles.", { cause: profileError });

  const profileMap = new Map<string, string>();
  for (const profile of [...(legacyProfiles.data ?? []), ...(memberProfiles.data ?? [])] as { id: string; full_name: string | null }[]) {
    profileMap.set(profile.id, profile.full_name?.trim() || "Unnamed user");
  }
  const legacyIds = new Set((legacyProfiles.data ?? []).map((profile) => profile.id));
  const userIds = [...new Set([...membershipIds, ...legacyIds])];
  if (!userIds.length) return [];

  const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) throw new Error("Could not load platform admin accounts.", { cause: usersError });
  const userMap = new Map((users.users ?? []).map((user) => [user.id, user.email ?? "No email"] as const));
  const rolesByUser = new Map<string, Set<PlatformRole>>();
  for (const row of validMemberships) {
    const role = row.role as PlatformRole;
    const roles = rolesByUser.get(row.user_id) ?? new Set<PlatformRole>();
    roles.add(role);
    rolesByUser.set(row.user_id, roles);
  }
  for (const userId of legacyIds) {
    const roles = rolesByUser.get(userId) ?? new Set<PlatformRole>();
    roles.add("super_admin");
    rolesByUser.set(userId, roles);
  }

  return userIds.map((userId) => ({
    userId,
    name: profileMap.get(userId) ?? "Unnamed user",
    email: userMap.get(userId) ?? "Unavailable",
    roles: [...(rolesByUser.get(userId) ?? [])].sort(),
  })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Platform company details are enriched only with domains the caller may read. */
export async function getCompanyDetail(orgId: string): Promise<CompanyDetail | null> {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.read")) return null;

  const admin = createAdminClient();
  if (!admin) return null;

  const { data: org } = await admin
    .from("organizations")
    .select("id, name, currency, is_active, created_at, tax_rate, timezone")
    .eq("id", orgId)
    .maybeSingle();
  if (!org) return null;
  const company = org as { id: string; name: string; currency: string; is_active: boolean; created_at: string; tax_rate: number; timezone: string };

  const canReadUsers = hasPlatformPermission(context.roles, "users.read");
  const canReadBilling = hasPlatformPermission(context.roles, "billing.read");
  const canReadModules = hasPlatformPermission(context.roles, "modules.read");
  const canReadSupport = hasPlatformPermission(context.roles, "support.read");

  const [ownerMembership, subscriptionResult, moduleCatalog, moduleAssignments, supportResult] = await Promise.all([
    canReadUsers
      ? admin.from("organization_members").select("user_id").eq("organization_id", orgId).eq("role", "owner")
      : Promise.resolve({ data: null, error: null }),
    canReadBilling
      ? admin.from("platform_subscriptions").select("plan_id, billing_interval, status, current_period_end, trial_ends_at").eq("organization_id", orgId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    canReadModules
      ? admin.from("platform_modules").select("module_key, name, available, default_enabled").order("sort_order")
      : Promise.resolve({ data: null, error: null }),
    canReadModules
      ? admin.from("organization_modules").select("module_key, enabled").eq("organization_id", orgId)
      : Promise.resolve({ data: null, error: null }),
    canReadSupport
      ? admin.from("platform_support_tickets").select("id", { count: "exact", head: true }).eq("organization_id", orgId).in("status", ["open", "in_progress", "waiting"])
      : Promise.resolve({ count: null, data: null, error: null }),
  ]);
  const relatedError = ownerMembership.error ?? subscriptionResult.error ?? moduleCatalog.error ?? moduleAssignments.error ?? supportResult.error;
  if (relatedError) throw new Error("Could not load company platform details.", { cause: relatedError });

  const ownerIds = (ownerMembership.data ?? []).map((member) => member.user_id);
  const owners = canReadUsers
    ? await Promise.all(ownerIds.map(async (ownerId) => {
        const [profileResult, userResult] = await Promise.all([
          admin.from("profiles").select("full_name").eq("id", ownerId).maybeSingle(),
          admin.auth.admin.getUserById(ownerId),
        ]);
        return {
          userId: ownerId,
          name: profileResult.data?.full_name?.trim() || "Company owner",
          email: userResult.data.user?.email ?? "Email unavailable",
        };
      }))
    : null;

  let subscription: CompanyDetail["subscription"] = null;
  if (canReadBilling) {
    const billing = subscriptionResult.data;
    let planName: string | null = null;
    if (billing?.plan_id) {
      const { data: plan, error } = await admin.from("platform_billing_plans").select("name").eq("id", billing.plan_id).maybeSingle();
      if (error) throw new Error("Could not load company plan details.", { cause: error });
      planName = plan?.name ?? null;
    }
    subscription = {
      planName,
      status: billing?.status ?? "unconfigured",
      interval: billing?.billing_interval ?? "monthly",
      periodEnd: billing?.current_period_end ? fmtDate(billing.current_period_end) : null,
      trialEndsAt: billing?.trial_ends_at ? fmtDate(billing.trial_ends_at) : null,
    };
  }

  const explicitModules = new Map((moduleAssignments.data ?? []).map((assignment) => [assignment.module_key, assignment.enabled] as const));
  const enabledModules = canReadModules
    ? (moduleCatalog.data ?? [])
        .filter((module) => module.available && (explicitModules.get(module.module_key) ?? module.default_enabled))
        .map((module) => ({ key: module.module_key, name: module.name }))
    : null;

  return {
    id: company.id,
    name: company.name,
    currency: company.currency,
    active: company.is_active,
    createdAt: fmtDate(company.created_at),
    taxRate: company.tax_rate,
    timezone: company.timezone,
    owners,
    subscription,
    enabledModules,
    openSupportCases: canReadSupport ? supportResult.count ?? 0 : null,
  };
}
