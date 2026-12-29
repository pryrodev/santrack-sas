import "server-only";

import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";

const DEFAULT_DOMAIN = "notification.santechconnect.com";
const DEFAULT_FROM_EMAIL = `no-reply@${DEFAULT_DOMAIN}`;
const TEMPLATE_KEYS = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "reauthentication",
  "email_change",
  "email_change_current",
  "email_change_new",
  "security_notification",
] as const;

export type EmailTemplateKey = (typeof TEMPLATE_KEYS)[number];
export type PlatformEmailSettings = {
  configured: boolean;
  senderDomain: string;
  fromName: string;
  fromEmail: string;
  templateIds: Record<EmailTemplateKey, string>;
};
export type ResendDomain = { id: string; name: string; status: string; records: { type: string; name: string; value: string; status: string; ttl: string; priority?: number }[] };
export type PlatformEmailTemplate = { id: string; alias: string; name: string; subject: string; html: string; text: string; status: "draft" | "published"; publishedAt: string | null; updatedAt: string };
export type PlatformEmailOverview = {
  settings: PlatformEmailSettings;
  domains: ResendDomain[];
  templates: PlatformEmailTemplate[];
  providerError: string | null;
  storageError: string | null;
};

type EmailRow = Database["public"]["Tables"]["platform_email_settings"]["Row"];
type EmailSave = Database["public"]["Tables"]["platform_email_settings"]["Insert"];
type EmailTemplateRow = Database["public"]["Tables"]["platform_email_templates"]["Row"];

const defaultTemplateIds: Record<EmailTemplateKey, string> = {
  signup: "santrack-auth-signup",
  invite: "santrack-auth-invite",
  magiclink: "santrack-auth-magic-link",
  recovery: "santrack-auth-recovery",
  reauthentication: "santrack-auth-reauthentication",
  email_change: "santrack-auth-email-change",
  email_change_current: "santrack-auth-email-change-current",
  email_change_new: "santrack-auth-email-change-new",
  security_notification: "santrack-auth-security-notification",
};

function getAdmin() {
  const admin = createAdminClient();
  if (!admin) throw new Error("The server database connection is not configured.");
  return admin;
}

async function getRow(): Promise<EmailRow | null> {
  const { data, error } = await getAdmin()
    .from("platform_email_settings")
    .select("*")
    .eq("singleton", true)
    .maybeSingle();
  if (error) {
    const details = error as { code?: string; message?: string };
    const missingTable = details.code === "PGRST205" || details.code === "42P01" || /platform_email_settings.*(not found|does not exist)|could not find.*platform_email_settings/i.test(details.message ?? "");
    throw new Error(missingTable
      ? "The platform email settings migration has not been applied to this database."
      : "Could not load email settings.", { cause: error });
  }
  return data;
}

async function getTemplateRows(): Promise<EmailTemplateRow[]> {
  const { data, error } = await getAdmin()
    .from("platform_email_templates")
    .select("*")
    .order("name", { ascending: true });
  if (error) {
    const details = error as { code?: string; message?: string };
    const missingTable = details.code === "PGRST205" || details.code === "42P01" || /platform_email_templates.*(not found|does not exist)|could not find.*platform_email_templates/i.test(details.message ?? "");
    throw new Error(missingTable
      ? "The SANTRACK email templates migration has not been applied to this database."
      : "Could not load SANTRACK email templates.", { cause: error });
  }
  return data ?? [];
}

function toPlatformEmailTemplate(row: EmailTemplateRow): PlatformEmailTemplate {
  return {
    id: row.id,
    alias: row.template_key,
    name: row.name,
    subject: row.subject,
    html: row.html_body,
    text: row.text_body,
    status: row.status === "published" ? "published" : "draft",
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

function templateMap(value: Json | null | undefined): Record<EmailTemplateKey, string> {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return Object.fromEntries(TEMPLATE_KEYS.map((key) => {
    const candidate = source[key];
    return [key, typeof candidate === "string" && candidate.trim() ? candidate.trim() : defaultTemplateIds[key]];
  })) as Record<EmailTemplateKey, string>;
}

function getEncryptionKeyMaterial() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) throw new Error("Email key encryption is unavailable because the server key is not configured.");
  return new TextEncoder().encode(`SANTRACK platform email key v1:${secret}`);
}

async function getCryptoKey() {
  const digest = await crypto.subtle.digest("SHA-256", getEncryptionKeyMaterial());
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptEmailProviderKey(plainText: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await getCryptoKey(), new TextEncoder().encode(plainText));
  return { ciphertext: Buffer.from(cipher).toString("base64"), iv: Buffer.from(iv).toString("base64") };
}

export async function decryptEmailProviderKey(row: Pick<EmailRow, "api_key_ciphertext" | "api_key_iv">) {
  if (!row.api_key_ciphertext || !row.api_key_iv) return null;
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(row.api_key_iv, "base64") },
      await getCryptoKey(),
      Buffer.from(row.api_key_ciphertext, "base64"),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("The saved Resend key could not be decrypted. Re-enter the API key to reconnect.");
  }
}

export async function getPlatformEmailSettings(): Promise<PlatformEmailSettings> {
  const row = await getRow();
  return {
    configured: Boolean(row?.api_key_ciphertext),
    senderDomain: row?.sender_domain ?? DEFAULT_DOMAIN,
    fromName: row?.from_name ?? "SANTRACK",
    fromEmail: row?.from_email ?? DEFAULT_FROM_EMAIL,
    templateIds: templateMap(row?.template_ids),
  };
}

async function getConfiguredResend() {
  const row = await getRow();
  const apiKey = row ? await decryptEmailProviderKey(row) : null;
  if (!row || !apiKey) throw new Error("Save a Resend API key before loading provider data.");
  return { resend: new Resend(apiKey), row };
}

export async function getConfiguredEmailSender() {
  const { resend, row } = await getConfiguredResend();
  return {
    resend,
    from: `${row.from_name} <${row.from_email}>`,
    templateIds: templateMap(row.template_ids),
  };
}

export async function getPlatformEmailOverview(): Promise<PlatformEmailOverview> {
  let settings: PlatformEmailSettings;
  let templates: PlatformEmailTemplate[];
  try {
    const [loadedSettings, templateRows] = await Promise.all([getPlatformEmailSettings(), getTemplateRows()]);
    settings = loadedSettings;
    templates = templateRows.map(toPlatformEmailTemplate);
  } catch (error) {
    return {
      settings: {
        configured: false,
        senderDomain: DEFAULT_DOMAIN,
        fromName: "SANTRACK",
        fromEmail: DEFAULT_FROM_EMAIL,
        templateIds: { ...defaultTemplateIds },
      },
      domains: [],
      templates: [],
      providerError: null,
      storageError: error instanceof Error ? error.message : "Could not load email settings.",
    };
  }
  if (!settings.configured) return { settings, domains: [], templates, providerError: null, storageError: null };

  try {
    const { resend, row } = await getConfiguredResend();
    const domainsResult = await resend.domains.list({ limit: 100 });
    if (domainsResult.error) throw new Error(domainsResult.error.message);

    const domains: ResendDomain[] = (domainsResult.data?.data ?? [])
      .filter((domain) => domain.name.toLowerCase() === row.sender_domain.toLowerCase())
      .map((domain) => ({
      id: domain.id,
      name: domain.name,
      status: domain.status,
      records: [],
    }));
    const selectedDomain = domains.find((domain) => domain.name.toLowerCase() === row.sender_domain.toLowerCase());
    if (selectedDomain) {
      const detail = await resend.domains.get(selectedDomain.id);
      if (!detail.error && detail.data) {
        selectedDomain.records = detail.data.records.map((record) => ({
          type: record.type,
          name: record.name,
          value: record.value,
          status: record.status,
          ttl: "ttl" in record ? record.ttl : "Auto",
          ...( "priority" in record && typeof record.priority === "number" ? { priority: record.priority } : {}),
        }));
      }
    }

    return {
      settings,
      domains,
      templates,
      providerError: null,
      storageError: null,
    };
  } catch (error) {
    return {
      settings,
      domains: [],
      templates,
      providerError: error instanceof Error ? error.message : "Could not connect to Resend.",
      storageError: null,
    };
  }
}

export async function savePlatformEmailRow(input: {
  apiKey?: string;
  senderDomain: string;
  fromName: string;
  fromEmail: string;
  templateIds: Record<EmailTemplateKey, string>;
  updatedBy: string;
}) {
  const current = await getRow();
  const apiKey = input.apiKey?.trim();
  const encrypted = apiKey ? await encryptEmailProviderKey(apiKey) : null;
  if (!encrypted && !current?.api_key_ciphertext) throw new Error("Enter a Resend API key to connect email delivery.");
  const keyToCheck = apiKey || (current ? await decryptEmailProviderKey(current) : null);
  if (!keyToCheck) throw new Error("Enter a Resend API key to connect email delivery.");
  const resend = new Resend(keyToCheck);
  const { error: connectionError } = await resend.domains.list({ limit: 1 });
  if (connectionError) throw new Error(`Could not connect to Resend: ${connectionError.message}`);

  const values: EmailSave = {
    singleton: true,
    api_key_ciphertext: encrypted?.ciphertext ?? current?.api_key_ciphertext ?? null,
    api_key_iv: encrypted?.iv ?? current?.api_key_iv ?? null,
    sender_domain: input.senderDomain,
    from_name: input.fromName,
    from_email: input.fromEmail,
    template_ids: input.templateIds,
    updated_by: input.updatedBy,
    updated_at: new Date().toISOString(),
  };
  const { error } = await getAdmin().from("platform_email_settings").upsert(values, { onConflict: "singleton" });
  if (error) throw new Error("Could not save email settings.", { cause: error });
}

export async function createResendDomain(domainName: string) {
  const { resend } = await getConfiguredResend();
  const { data, error } = await resend.domains.create({ name: domainName, capabilities: { sending: "enabled", receiving: "disabled" } });
  if (error) throw new Error(error.message);
  return data;
}

export async function verifyResendDomain(domainId: string) {
  const { resend } = await getConfiguredResend();
  const { error } = await resend.domains.verify(domainId);
  if (error) throw new Error(error.message);
}

export async function createPlatformEmailTemplate(input: {
  name: string;
  subject: string;
  html: string;
  text?: string;
  createdBy: string;
}) {
  const { data: listed, error: listError } = await getAdmin().from("platform_email_templates").select("template_key");
  if (listError) throw new Error("Could not check existing SANTRACK email template aliases.", { cause: listError });
  const usedAliases = new Set((listed ?? []).map((template) => template.template_key.toLowerCase()));
  const slug = input.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "") || "template";
  const baseAlias = `santrack-${slug}`;
  let alias = baseAlias;
  let suffix = 2;
  while (usedAliases.has(alias)) alias = `${baseAlias}-${suffix++}`;
  const { data, error } = await getAdmin()
    .from("platform_email_templates")
    .insert({
      template_key: alias,
      name: input.name,
      subject: input.subject,
      html_body: input.html,
      text_body: input.text ?? "",
      status: "draft",
      created_by: input.createdBy,
      updated_by: input.createdBy,
    })
    .select("*")
    .single();
  if (error) throw new Error("Could not save the SANTRACK email template.", { cause: error });
  return toPlatformEmailTemplate(data);
}

export async function publishPlatformEmailTemplate(templateId: string, updatedBy: string) {
  const { data, error } = await getAdmin()
    .from("platform_email_templates")
    .update({ status: "published", published_at: new Date().toISOString(), updated_at: new Date().toISOString(), updated_by: updatedBy })
    .eq("id", templateId)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Could not publish the SANTRACK email template.", { cause: error });
  if (!data) throw new Error("This draft template could not be found or has already been published.");
}

export async function setPlatformEmailTemplateStatus(templateId: string, status: "draft" | "published", updatedBy: string) {
  if (status === "draft") {
    const { data: template, error: lookupError } = await getAdmin()
      .from("platform_email_templates")
      .select("template_key")
      .eq("id", templateId)
      .maybeSingle();
    if (lookupError) throw new Error("Could not load the SANTRACK email template.", { cause: lookupError });
    if (!template) throw new Error("The SANTRACK email template could not be found.");
    const settings = await getRow();
    if (Object.values(templateMap(settings?.template_ids)).includes(template.template_key)) {
      throw new Error("This template is assigned to an email workflow. Reassign the workflow before disabling it.");
    }
  }
  const now = new Date().toISOString();
  const { data, error } = await getAdmin()
    .from("platform_email_templates")
    .update({ status, published_at: status === "published" ? now : null, updated_at: now, updated_by: updatedBy })
    .eq("id", templateId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Could not update the SANTRACK email template status.", { cause: error });
  if (!data) throw new Error("The SANTRACK email template could not be found.");
}

export async function updatePlatformEmailTemplate(templateId: string, input: {
  name: string;
  subject: string;
  html: string;
  text: string;
  updatedBy: string;
}) {
  const { data, error } = await getAdmin()
    .from("platform_email_templates")
    .update({
      name: input.name,
      subject: input.subject,
      html_body: input.html,
      text_body: input.text,
      updated_at: new Date().toISOString(),
      updated_by: input.updatedBy,
    })
    .eq("id", templateId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error("Could not update the SANTRACK email template.", { cause: error });
  if (!data) throw new Error("The SANTRACK email template could not be found.");
  return toPlatformEmailTemplate(data);
}

export async function deletePlatformEmailTemplate(templateId: string) {
  const { data: template, error: lookupError } = await getAdmin()
    .from("platform_email_templates")
    .select("template_key")
    .eq("id", templateId)
    .maybeSingle();
  if (lookupError) throw new Error("Could not load the SANTRACK email template.", { cause: lookupError });
  if (!template) throw new Error("The SANTRACK email template could not be found.");
  const settings = await getRow();
  if (Object.values(templateMap(settings?.template_ids)).includes(template.template_key)) {
    throw new Error("This template is assigned to an email workflow. Unassign it before deleting.");
  }
  const { error } = await getAdmin().from("platform_email_templates").delete().eq("id", templateId);
  if (error) throw new Error("Could not delete the SANTRACK email template.", { cause: error });
}

function htmlEscape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function renderTemplateContent(content: string, variables: Record<string, string | number>, escapeValues: boolean) {
  const rendered = content.replace(/\{\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}\}/g, (_match, key: string) => {
    const value = variables[key];
    if (value === undefined) return "";
    const stringValue = String(value);
    return escapeValues ? htmlEscape(stringValue) : stringValue;
  });
  if (/\{\{\{[^}]+\}\}\}/.test(rendered)) throw new Error("The email template contains an unsupported variable.");
  return rendered;
}

async function getPublishedTemplate(templateRef: string) {
  const query = getAdmin().from("platform_email_templates").select("*").eq("status", "published");
  const { data, error } = /^[0-9a-f-]{36}$/i.test(templateRef)
    ? await query.eq("id", templateRef).maybeSingle()
    : await query.eq("template_key", templateRef).maybeSingle();
  if (error) throw new Error("Could not load the SANTRACK email template.", { cause: error });
  if (!data) throw new Error("Choose a published SANTRACK email template.");
  return data;
}

export async function sendPlatformEmailTest(input: { to: string; templateId: string }) {
  const { resend, row } = await getConfiguredResend();
  const template = toPlatformEmailTemplate(await getPublishedTemplate(input.templateId));
  const variables = {
    ACTION_TYPE: "test",
    CONFIRMATION_URL: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3003"}/login`,
    EMAIL: input.to,
    NAME: "SANTRACK System Admin",
    NEW_EMAIL: "",
    SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3003",
    TOKEN: "123456",
  };
  const { error } = await resend.emails.send({
    from: `${row.from_name} <${row.from_email}>`,
    to: [input.to],
    subject: renderTemplateContent(template.subject, variables, false),
    html: renderTemplateContent(template.html, variables, true),
    ...(template.text ? { text: renderTemplateContent(template.text, variables, false) } : {}),
  });
  if (error) throw new Error(error.message);
}

export async function sendConfiguredPlatformTemplate(input: {
  to: string | string[];
  template: EmailTemplateKey;
  variables: Record<string, string | number>;
  idempotencyKey?: string;
}) {
  const { resend, from, templateIds } = await getConfiguredEmailSender();
  const template = toPlatformEmailTemplate(await getPublishedTemplate(templateIds[input.template]));
  const variables = Object.fromEntries(Object.entries(input.variables).map(([key, value]) => [key.toUpperCase(), value]));
  const { data, error } = await resend.emails.send({
    from,
    to: input.to,
    subject: renderTemplateContent(template.subject, variables, false),
    html: renderTemplateContent(template.html, variables, true),
    ...(template.text ? { text: renderTemplateContent(template.text, variables, false) } : {}),
  }, input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined);
  if (error) throw new Error(`Resend could not send the email: ${error.message}`);
  return data;
}

export const defaultPlatformEmailTemplateIds = defaultTemplateIds;
