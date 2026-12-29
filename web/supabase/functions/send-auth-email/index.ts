import { Resend } from "npm:resend@6";
import { Webhook } from "npm:standardwebhooks@1";

type EmailAction =
  | "signup"
  | "invite"
  | "magiclink"
  | "recovery"
  | "email_change"
  | "email"
  | "reauthentication"
  | "password_changed_notification"
  | "email_changed_notification"
  | "phone_changed_notification"
  | "identity_linked_notification"
  | "identity_unlinked_notification"
  | "mfa_factor_enrolled_notification"
  | "mfa_factor_unenrolled_notification";

type AuthEmailEvent = {
  user: { email: string; new_email?: string; user_metadata?: Record<string, unknown> };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type: EmailAction;
    site_url: string;
    token_new: string;
    token_hash_new: string;
    old_email?: string;
  };
};

type StoredEmailSettings = {
  api_key_ciphertext: string | null;
  api_key_iv: string | null;
  sender_domain: string;
  from_name: string;
  from_email: string;
  template_ids: Record<string, string>;
};

type RuntimeEmailSettings = StoredEmailSettings & { resend: Resend };
type StoredEmailTemplate = { subject: string; html_body: string; text_body: string };

const defaultTemplates: Record<string, string> = {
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

function fallbackTemplateKey(action: Exclude<EmailAction, "email_change">) {
  if (action === "email" || action === "reauthentication") return "reauthentication";
  if (action.endsWith("_notification")) return "security_notification";
  return action;
}

function base64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function decryptApiKey(settings: StoredEmailSettings, serviceRoleKey: string) {
  if (!settings.api_key_ciphertext || !settings.api_key_iv) throw new Error("Resend is not configured by a SANTRACK administrator.");
  const material = new TextEncoder().encode(`SANTRACK platform email key v1:${serviceRoleKey}`);
  const digest = await crypto.subtle.digest("SHA-256", material);
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(settings.api_key_iv) },
    key,
    base64ToBytes(settings.api_key_ciphertext),
  );
  return new TextDecoder().decode(plaintext);
}

async function loadEmailSettings(): Promise<RuntimeEmailSettings> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Supabase server configuration is missing.");
  const response = await fetch(`${supabaseUrl}/rest/v1/platform_email_settings?singleton=eq.true&select=api_key_ciphertext,api_key_iv,sender_domain,from_name,from_email,template_ids&limit=1`, {
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
  });
  if (!response.ok) throw new Error("Could not load SANTRACK email settings.");
  const [settings] = await response.json() as StoredEmailSettings[];
  if (!settings) throw new Error("A SANTRACK administrator must connect Resend in System Settings.");
  const apiKey = await decryptApiKey(settings, serviceRoleKey);
  return { ...settings, resend: new Resend(apiKey) };
}

function getVerificationUrl(event: AuthEmailEvent, tokenHash: string, action: EmailAction) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!supabaseUrl) throw new Error("SUPABASE_URL is not configured.");
  const url = new URL("/auth/v1/verify", supabaseUrl);
  url.searchParams.set("token", tokenHash);
  url.searchParams.set("type", action);
  url.searchParams.set("redirect_to", event.email_data.redirect_to);
  return url.toString();
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function renderTemplate(content: string, variables: Record<string, string>, escapeValues: boolean) {
  const rendered = content.replace(/\{\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}\}/g, (_match, key: string) => {
    const value = variables[key] ?? "";
    return escapeValues ? escapeHtml(value) : value;
  });
  if (/\{\{\{[^}]+\}\}\}/.test(rendered)) throw new Error("The SANTRACK email template contains an unsupported variable.");
  return rendered;
}

async function loadPublishedTemplate(templateKey: string): Promise<StoredEmailTemplate> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Supabase server configuration is missing.");
  const query = new URL("/rest/v1/platform_email_templates", supabaseUrl);
  query.searchParams.set("template_key", `eq.${templateKey}`);
  query.searchParams.set("status", "eq.published");
  query.searchParams.set("select", "subject,html_body,text_body");
  query.searchParams.set("limit", "1");
  const response = await fetch(query, {
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
  });
  if (!response.ok) throw new Error("Could not load the SANTRACK email template.");
  const [template] = await response.json() as StoredEmailTemplate[];
  if (!template) throw new Error(`The SANTRACK email template ${templateKey} is missing or unpublished.`);
  return template;
}

async function send(input: {
  configuration: RuntimeEmailSettings;
  to: string;
  template: string;
  event: AuthEmailEvent;
  token: string;
  tokenHash: string;
  action: EmailAction;
  newEmail?: string;
}) {
  const { configuration } = input;
  const template = await loadPublishedTemplate(input.template);
  const variables = {
    ACTION_TYPE: input.action,
    CONFIRMATION_URL: input.tokenHash ? getVerificationUrl(input.event, input.tokenHash, input.action) : "",
    EMAIL: input.to,
    NAME: String(input.event.user.user_metadata?.full_name ?? input.event.user.user_metadata?.name ?? ""),
    NEW_EMAIL: input.newEmail ?? "",
    SITE_URL: input.event.email_data.site_url,
    TOKEN: input.token,
  };
  const { error } = await configuration.resend.emails.send({
    from: `${configuration.from_name} <${configuration.from_email}>`,
    to: [input.to],
    subject: renderTemplate(template.subject, variables, false),
    html: renderTemplate(template.html_body, variables, true),
    ...(template.text_body ? { text: renderTemplate(template.text_body, variables, false) } : {}),
  }, { idempotencyKey: `supabase-auth-${input.action}-${input.to}-${input.tokenHash || "notification"}` });
  if (error) throw new Error(error.message);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });

  const hookSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET")?.replace(/^v1,whsec_/, "");
  if (!hookSecret) {
    console.error("Auth hook signature configuration is missing.");
    return Response.json({ error: "Email hook is not configured." }, { status: 500 });
  }

  let event: AuthEmailEvent;
  try {
    const payload = await request.text();
    event = new Webhook(hookSecret).verify(payload, Object.fromEntries(request.headers)) as AuthEmailEvent;
  } catch {
    return Response.json({ error: "Invalid auth hook signature." }, { status: 401 });
  }

  try {
    const action = event.email_data.email_action_type;
    const configuration = await loadEmailSettings();
    if (action === "email_change") {
      const { token, token_hash, token_new, token_hash_new } = event.email_data;
      const hasTwoConfirmations = Boolean(token_hash_new && token_hash && event.user.new_email);

      if (hasTwoConfirmations) {
        await Promise.all([
          send({
            configuration,
            to: event.user.email,
            template: configuration.template_ids.email_change_current || defaultTemplates.email_change_current,
            event,
            token,
            tokenHash: token_hash_new,
            action,
            newEmail: event.user.new_email,
          }),
          send({
            configuration,
            to: event.user.new_email!,
            template: configuration.template_ids.email_change_new || defaultTemplates.email_change_new,
            event,
            token: token_new,
            tokenHash: token_hash,
            action,
            newEmail: event.user.new_email,
          }),
        ]);
      } else {
        const tokenValue = token || token_new;
        const hash = token_hash || token_hash_new;
        const recipient = event.user.new_email || event.user.email;
        await send({
          configuration,
          to: recipient,
          template: configuration.template_ids.email_change || defaultTemplates.email_change,
          event,
          token: tokenValue,
          tokenHash: hash,
          action,
          newEmail: event.user.new_email,
        });
      }
    } else {
      await send({
        configuration,
        to: event.user.email,
        template: configuration.template_ids[fallbackTemplateKey(action)] || defaultTemplates[fallbackTemplateKey(action)],
        event,
        token: event.email_data.token,
        tokenHash: event.email_data.token_hash,
        action,
      });
    }
  } catch (error) {
    console.error("Auth email delivery failed.", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "Email delivery failed." }, { status: 502 });
  }

  return Response.json({});
});
