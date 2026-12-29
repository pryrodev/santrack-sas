import "server-only";

import { sendConfiguredPlatformTemplate, type EmailTemplateKey } from "@/features/platform/email/server";

export type SantrackEmailTemplate = EmailTemplateKey;
export type EmailTemplateVariables = Record<string, string | number>;

/** Send a published SANTRACK template through Resend from a server-side workflow. */
export async function sendSantrackTemplateEmail(input: {
  to: string | string[];
  template: SantrackEmailTemplate;
  variables: EmailTemplateVariables;
  idempotencyKey?: string;
}) {
  return sendConfiguredPlatformTemplate(input);
}
