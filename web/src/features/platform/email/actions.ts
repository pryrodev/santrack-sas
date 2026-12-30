"use server";

import { revalidatePath } from "next/cache";
import { getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import {
  createResendDomain,
  createPlatformEmailTemplate as createStoredPlatformEmailTemplate,
  defaultPlatformEmailTemplateIds,
  deletePlatformEmailTemplate as deleteStoredPlatformEmailTemplate,
  savePlatformEmailRow,
  sendPlatformEmailTest,
  setPlatformEmailTemplateStatus as setStoredPlatformEmailTemplateStatus,
  updatePlatformEmailTemplate as updateStoredPlatformEmailTemplate,
  verifyResendDomain,
  publishPlatformEmailTemplate as publishStoredPlatformEmailTemplate,
  type EmailTemplateKey,
} from "./server";

export type PlatformEmailActionResult = { ok: true } | { ok: false; error: string };
export type PlatformEmailValueResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function authorizedContext() {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "settings.manage", context.permissions)) throw new Error("You do not have permission to manage SANTRACK email settings.");
  if (!context.userId) throw new Error("Sign in to manage SANTRACK email settings.");
  return context;
}

export async function updatePlatformEmailSettings(formData: FormData): Promise<PlatformEmailActionResult> {
  try {
    const context = await authorizedContext();
    const userId = context.userId;
    if (!userId) return { ok: false, error: "Sign in to manage SANTRACK email settings." };
    const senderDomain = String(formData.get("sender_domain") ?? "").trim().toLowerCase();
    const fromName = String(formData.get("from_name") ?? "SANTRACK").trim();
    const fromEmail = String(formData.get("from_email") ?? "").trim().toLowerCase();
    const apiKey = String(formData.get("api_key") ?? "").trim();
    if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(senderDomain)) {
      return { ok: false, error: "Enter a valid sender domain." };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail) || !fromEmail.endsWith(`@${senderDomain}`)) {
      return { ok: false, error: `Use a sender address on ${senderDomain}.` };
    }
    if (!fromName || fromName.length > 80) return { ok: false, error: "Enter a sender name under 80 characters." };
    if (apiKey && !/^re_.{8,}$/.test(apiKey)) return { ok: false, error: "Enter a valid Resend API key." };

    const templateIds = { ...defaultPlatformEmailTemplateIds } as Record<EmailTemplateKey, string>;
    for (const key of Object.keys(templateIds) as EmailTemplateKey[]) {
      const value = String(formData.get(`template_${key}`) ?? "").trim();
      if (value) {
        if (value.length > 200) return { ok: false, error: "Template aliases and IDs must be under 200 characters." };
        templateIds[key] = value;
      }
    }
    await savePlatformEmailRow({ apiKey: apiKey || undefined, senderDomain, fromName, fromEmail, templateIds, updatedBy: userId });
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not save email settings." };
  }
}

export async function addPlatformEmailDomain(domainName: string): Promise<PlatformEmailValueResult<{ id: string; name: string; status: string; records: unknown[] }>> {
  try {
    await authorizedContext();
    const name = domainName.trim().toLowerCase();
    if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name)) {
      return { ok: false, error: "Enter a valid sender domain." };
    }
    const result = await createResendDomain(name);
    return { ok: true, value: { id: result.id, name: result.name, status: result.status, records: result.records } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not add the sender domain." };
  }
}

export async function verifyPlatformEmailDomain(domainId: string): Promise<PlatformEmailActionResult> {
  try {
    await authorizedContext();
    if (!/^[a-f0-9-]{12,}$/i.test(domainId)) return { ok: false, error: "Invalid Resend domain." };
    await verifyResendDomain(domainId);
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not verify the sender domain." };
  }
}

export async function sendPlatformEmailTestAction(to: string, templateId: string): Promise<PlatformEmailActionResult> {
  try {
    await authorizedContext();
    const recipient = to.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return { ok: false, error: "Enter a valid test recipient address." };
    if (!templateId.trim()) return { ok: false, error: "Choose a published template first." };
    await sendPlatformEmailTest({ to: recipient, templateId: templateId.trim() });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not send the test email." };
  }
}

export async function createPlatformEmailTemplate(formData: FormData): Promise<PlatformEmailValueResult<{ alias: string }>> {
  try {
    const context = await authorizedContext();
    if (!context.userId) return { ok: false, error: "Sign in to manage SANTRACK email settings." };
    const name = String(formData.get("name") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const html = String(formData.get("html") ?? "").trim();
    const text = String(formData.get("text") ?? "").trim();
    if (name.length < 2 || name.length > 100) return { ok: false, error: "Template name must be 2 to 100 characters." };
    if (!subject || subject.length > 200) return { ok: false, error: "Subject is required and must be under 200 characters." };
    if (!html || html.length > 200_000) return { ok: false, error: "HTML content is required and must be under 200 KB." };
    if (text.length > 200_000) return { ok: false, error: "Plain text content must be under 200 KB." };
    const content = `${subject}\n${html}\n${text}`;
    if (/\{\{(?!\{)|\{\{\{[^}]*\}\}(?!\})/.test(content)) {
      return { ok: false, error: "Use template variable syntax like {{{NAME}}} with uppercase variable names." };
    }
    const supportedVariables = new Set(["NAME", "EMAIL", "NEW_EMAIL", "SITE_URL", "ACTION_TYPE", "TOKEN", "CONFIRMATION_URL"]);
    const usedVariables = [...content.matchAll(/\{\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}\}/g)].map((match) => match[1]);
    if (usedVariables.some((variable) => !supportedVariables.has(variable))) {
      return { ok: false, error: "The template contains an unsupported variable." };
    }
    const template = await createStoredPlatformEmailTemplate({ name, subject, html, text: text || undefined, createdBy: context.userId });
    revalidatePath("/settings");
    return { ok: true, value: { alias: template.alias } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not create the email template." };
  }
}

export async function publishPlatformEmailTemplate(templateId: string): Promise<PlatformEmailActionResult> {
  try {
    const context = await authorizedContext();
    if (!context.userId) return { ok: false, error: "Sign in to manage SANTRACK email settings." };
    if (!/^[a-f0-9-]{12,}$/i.test(templateId)) return { ok: false, error: "Invalid email template." };
    await publishStoredPlatformEmailTemplate(templateId, context.userId);
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not publish the email template." };
  }
}

export async function setPlatformEmailTemplateStatusAction(templateId: string, status: "draft" | "published"): Promise<PlatformEmailActionResult> {
  try {
    const context = await authorizedContext();
    if (!context.userId) return { ok: false, error: "Sign in to manage SANTRACK email settings." };
    if (!/^[a-f0-9-]{12,}$/i.test(templateId)) return { ok: false, error: "Invalid email template." };
    if (status !== "draft" && status !== "published") return { ok: false, error: "Invalid email template status." };
    await setStoredPlatformEmailTemplateStatus(templateId, status, context.userId);
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not update email template status." };
  }
}

export async function updatePlatformEmailTemplateAction(templateId: string, formData: FormData): Promise<PlatformEmailActionResult> {
  try {
    const context = await authorizedContext();
    if (!context.userId) return { ok: false, error: "Sign in to manage SANTRACK email settings." };
    if (!/^[a-f0-9-]{12,}$/i.test(templateId)) return { ok: false, error: "Invalid email template." };
    const name = String(formData.get("name") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const html = String(formData.get("html") ?? "").trim();
    const text = String(formData.get("text") ?? "").trim();
    if (name.length < 2 || name.length > 100) return { ok: false, error: "Template name must be 2 to 100 characters." };
    if (!subject || subject.length > 200) return { ok: false, error: "Subject is required and must be under 200 characters." };
    if (!html || html.length > 200_000) return { ok: false, error: "HTML content is required and must be under 200 KB." };
    if (text.length > 200_000) return { ok: false, error: "Plain text content must be under 200 KB." };
    const content = `${subject}\n${html}\n${text}`;
    if (/\{\{(?!\{)|\{\{\{[^}]*\}\}(?!\})/.test(content)) {
      return { ok: false, error: "Use template variable syntax like {{{NAME}}} with uppercase variable names." };
    }
    const supportedVariables = new Set(["NAME", "EMAIL", "NEW_EMAIL", "SITE_URL", "ACTION_TYPE", "TOKEN", "CONFIRMATION_URL"]);
    if ([...content.matchAll(/\{\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}\}/g)].some((match) => !supportedVariables.has(match[1]))) {
      return { ok: false, error: "The template contains an unsupported variable." };
    }
    await updateStoredPlatformEmailTemplate(templateId, { name, subject, html, text, updatedBy: context.userId });
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not update the email template." };
  }
}

export async function deletePlatformEmailTemplateAction(templateId: string): Promise<PlatformEmailActionResult> {
  try {
    await authorizedContext();
    if (!/^[a-f0-9-]{12,}$/i.test(templateId)) return { ok: false, error: "Invalid email template." };
    await deleteStoredPlatformEmailTemplate(templateId);
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not delete the email template." };
  }
}
