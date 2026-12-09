import { formatApplicationRef } from "@/lib/displayId";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";

function getPortalBaseUrl(): string {
  const raw =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";
  return raw.replace(/\/+$/, "");
}

/**
 * Sends a WhatsApp Business prompt to an agent immediately after basic account verification
 * reminding them to complete agency KYC uploads.
 */
export async function sendAgentKycPromptWhatsApp(params: {
  userId: string;
  firstName: string;
  phone?: string | null;
}) {
  if (!params.phone) return null;
  const baseUrl = getPortalBaseUrl();
  const uploadUrl = `${baseUrl}/portal/agent/complete-profile`;

  return sendWhatsAppTemplate({
    to: params.phone,
    templateName: "ggba_agent_kyc_prompt",
    bodyVariables: [params.firstName || "Partner", uploadUrl],
    previewText: `Hello ${params.firstName || "Partner"}, welcome to GGBA Global! Please upload your agency KYC documents here: ${uploadUrl}`,
    userId: params.userId,
  });
}

/**
 * Forwards application updates (status change, message, submission) to an Agent's WhatsApp.
 */
export async function sendApplicationAlertWhatsApp(params: {
  userId?: string;
  phone?: string | null;
  recipientName: string;
  applicationId: string;
  summary: string;
  portalPath?: string;
}) {
  if (!params.phone) return null;
  const baseUrl = getPortalBaseUrl();
  const ref = formatApplicationRef(params.applicationId);
  const url = `${baseUrl}${params.portalPath || "/portal/agent/applicants"}`;

  return sendWhatsAppTemplate({
    to: params.phone,
    templateName: "ggba_application_update",
    bodyVariables: [
      params.recipientName || "Partner",
      ref,
      params.summary.slice(0, 240),
      url,
    ],
    previewText: `Hello ${params.recipientName || "Partner"}, update on ${ref}: ${params.summary} (${url})`,
    userId: params.userId,
    applicationId: params.applicationId,
  });
}

/**
 * Sends scheduled reminder alerts via WhatsApp alongside Email.
 */
export async function sendReminderWhatsApp(params: {
  userId: string;
  phone?: string | null;
  firstName: string;
  rule: "KYC_INCOMPLETE" | "INACTIVE" | "PENDING_WORK";
  applicationId?: string;
}) {
  if (!params.phone) return null;
  const baseUrl = getPortalBaseUrl();
  const name = params.firstName || "Partner";

  if (params.rule === "KYC_INCOMPLETE") {
    const url = `${baseUrl}/portal/agent/complete-profile`;
    return sendWhatsAppTemplate({
      to: params.phone,
      templateName: "ggba_kyc_reminder",
      bodyVariables: [name, url],
      previewText: `Reminder for ${name}: Your GGBA Global agent KYC verification is incomplete. Upload documents: ${url}`,
      userId: params.userId,
    });
  }

  if (params.rule === "INACTIVE") {
    const url = `${baseUrl}/portal/login`;
    return sendWhatsAppTemplate({
      to: params.phone,
      templateName: "ggba_inactive_reminder",
      bodyVariables: [name, url],
      previewText: `Hello ${name}, sign in to your GGBA Global portal to check pending updates: ${url}`,
      userId: params.userId,
    });
  }

  const ref = params.applicationId ? formatApplicationRef(params.applicationId) : "Application";
  const url = params.applicationId
    ? `${baseUrl}/portal/agent/applicants/${params.applicationId}`
    : `${baseUrl}/portal/agent/applicants`;

  return sendWhatsAppTemplate({
    to: params.phone,
    templateName: "ggba_pending_work_reminder",
    bodyVariables: [name, ref, url],
    previewText: `Action required for ${name}: ${ref} has pending documents/actions awaiting your update: ${url}`,
    userId: params.userId,
    applicationId: params.applicationId,
  });
}
