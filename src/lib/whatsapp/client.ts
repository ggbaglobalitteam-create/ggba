import crypto from "crypto";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getSupportWhatsAppDisplay, getSupportWhatsAppNumber } from "@/lib/whatsapp/config";
import { getWhatsAppApiVersion } from "@/lib/whatsapp/meta";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/policy";

export type WhatsAppProviderMode = "meta" | "dry_run";

export type WhatsAppConfigStatus = {
  provider: WhatsAppProviderMode;
  configured: boolean;
  sendingEnabled: boolean;
  apiVersion: string;
  phoneNumberIdSet: boolean;
  accessTokenSet: boolean;
  businessAccountIdSet: boolean;
  webhookVerifyTokenSet: boolean;
  supportNumber: string;
  supportDisplay: string;
};

export type SendWhatsAppTemplateInput = {
  to: string;
  templateName: string;
  languageCode?: string;
  bodyVariables?: string[];
  buttonUrlParam?: string;
  previewText?: string;
  userId?: string;
  applicationId?: string;
  bulkLogId?: string;
  purpose?: string;
};

export type SendWhatsAppTextInput = {
  to: string;
  body: string;
  userId?: string;
  applicationId?: string;
};

export type WhatsAppSendResult = {
  ok: boolean;
  skipped?: boolean;
  status: "SENT" | "DRY_RUN" | "SKIPPED" | "FAILED";
  provider: "META_CLOUD" | "DRY_RUN";
  recipientPhone: string;
  providerMessageId?: string;
  errorCode?: number;
  error?: string;
};

/**
 * Optional comma-separated allow-list (`WHATSAPP_SANDBOX_ALLOWED_NUMBERS`) for local/sandbox runs.
 * When set, numbers outside this list are cleanly skipped before calling Meta.
 */
function getSandboxAllowedNumbers(): Set<string> | null {
  const raw = process.env.WHATSAPP_SANDBOX_ALLOWED_NUMBERS?.trim();
  if (!raw) return null;
  const parsed = raw
    .split(/[,\s;]+/)
    .map((item) => normalizeWhatsAppPhone(item))
    .filter((item): item is string => Boolean(item));
  return parsed.length > 0 ? new Set(parsed) : null;
}

export function isNotInAllowedListError(errorCode?: number, errorMessage?: string): boolean {
  if (errorCode === 131030) return true;
  return Boolean(errorMessage && errorMessage.toLowerCase().includes("not in allowed list"));
}

/**
 * Normalizes a phone number into digits-only E.164 format (without leading '+').
 */
export function normalizePhoneToE164(raw: string | null | undefined): string | null {
  return normalizeWhatsAppPhone(raw);
}

export function getWhatsAppConfigStatus(): WhatsAppConfigStatus {
  const phoneNumberIdSet = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
  const accessTokenSet = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim());
  const businessAccountIdSet = Boolean(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim());
  const webhookVerifyTokenSet = Boolean(
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() ||
      process.env.WHATSAPP_VERIFY_TOKEN?.trim()
  );

  const forcedDryRun = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase() === "dry_run";
  const explicitlyDisabled = process.env.WHATSAPP_ENABLED?.trim().toLowerCase() === "false";
  const configured = phoneNumberIdSet && accessTokenSet;
  const sendingEnabled = !forcedDryRun && !explicitlyDisabled && configured;
  const provider: WhatsAppProviderMode = sendingEnabled ? "meta" : "dry_run";

  return {
    provider,
    configured,
    sendingEnabled,
    apiVersion: getWhatsAppApiVersion(),
    phoneNumberIdSet,
    accessTokenSet,
    businessAccountIdSet,
    webhookVerifyTokenSet,
    supportNumber: getSupportWhatsAppNumber(),
    supportDisplay: getSupportWhatsAppDisplay(),
  };
}

export function isMissingWhatsAppTableError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2021"
  );
}

async function persistMessageLog(data: {
  recipientPhone: string;
  userId?: string;
  applicationId?: string;
  bulkLogId?: string;
  templateName?: string;
  templateLanguage?: string;
  purpose?: string;
  parameters?: string[];
  messageBody?: string;
  direction?: "OUTBOUND" | "INBOUND";
  status: string;
  provider: "META_CLOUD" | "DRY_RUN";
  providerMessageId?: string;
  error?: string;
}) {
  try {
    await prisma.whatsAppMessageLog.create({
      data: {
        recipientPhone: data.recipientPhone,
        userId: data.userId ?? null,
        applicationId: data.applicationId ?? null,
        bulkLogId: data.bulkLogId ?? null,
        templateName: data.templateName ?? null,
        templateLanguage: data.templateLanguage ?? null,
        purpose: data.purpose ?? null,
        parameters: data.parameters ? (data.parameters as Prisma.InputJsonValue) : undefined,
        messageBody: data.messageBody ? data.messageBody.slice(0, 2000) : null,
        direction: data.direction ?? "OUTBOUND",
        status: data.status,
        provider: data.provider,
        providerMessageId: data.providerMessageId ?? null,
        error: data.error ? data.error.slice(0, 1000) : null,
      },
    });
  } catch (err) {
    if (isMissingWhatsAppTableError(err)) return;
    console.error("[whatsapp] Failed to log message:", err);
  }
}

async function postToMetaCloudApi(payload: Record<string, unknown>): Promise<{
  ok: boolean;
  messageId?: string;
  errorCode?: number;
  error?: string;
}> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

  if (!phoneNumberId || !accessToken) {
    return { ok: false, error: "Meta WhatsApp Cloud API credentials are not configured." };
  }

  const version = getWhatsAppApiVersion();
  const endpoint = `https://graph.facebook.com/${version}/${encodeURIComponent(phoneNumberId)}/messages`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  const json = (await response.json().catch(() => null)) as
    | {
        messages?: Array<{ id?: string }>;
        error?: { message?: string; code?: number; error_data?: { details?: string } };
      }
    | null;

  if (!response.ok) {
    const details = json?.error?.error_data?.details;
    const msg = json?.error?.message || `Meta API HTTP ${response.status}`;
    return {
      ok: false,
      errorCode: json?.error?.code,
      error: details ? `${msg} (${details})` : msg,
    };
  }

  return {
    ok: true,
    messageId: json?.messages?.[0]?.id,
  };
}

/**
 * Sends a Meta-approved WhatsApp Business template message (business-initiated).
 * Falls back safely to DRY_RUN logging if Meta credentials are not configured or sending is disabled.
 */
export async function sendWhatsAppTemplate(
  input: SendWhatsAppTemplateInput
): Promise<WhatsAppSendResult> {
  const recipientPhone = normalizePhoneToE164(input.to);
  if (!recipientPhone) {
    return {
      ok: false,
      status: "FAILED",
      provider: "DRY_RUN",
      recipientPhone: input.to,
      error: "Invalid phone number (must include country code, 8–15 digits).",
    };
  }

  const config = getWhatsAppConfigStatus();
  const languageCode = input.languageCode?.trim() || "en";

  const sandboxAllowed = getSandboxAllowedNumbers();
  if (config.provider === "meta" && sandboxAllowed && !sandboxAllowed.has(recipientPhone)) {
    const skipMsg = "Skipped: recipient not in WHATSAPP_SANDBOX_ALLOWED_NUMBERS.";
    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      bulkLogId: input.bulkLogId,
      templateName: input.templateName,
      templateLanguage: languageCode,
      purpose: input.purpose,
      parameters: input.bodyVariables,
      messageBody: input.previewText,
      status: "SKIPPED",
      provider: "META_CLOUD",
      error: skipMsg,
    });
    return {
      ok: false,
      skipped: true,
      status: "SKIPPED",
      provider: "META_CLOUD",
      recipientPhone,
      errorCode: 131030,
      error: skipMsg,
    };
  }

  if (config.provider === "dry_run") {
    const simulatedId = `dryrun_${crypto.randomUUID()}`;
    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      bulkLogId: input.bulkLogId,
      templateName: input.templateName,
      templateLanguage: languageCode,
      purpose: input.purpose,
      parameters: input.bodyVariables,
      messageBody:
        input.previewText ||
        `Template: ${input.templateName} | Vars: ${(input.bodyVariables ?? []).join(", ")}`,
      status: "DRY_RUN",
      provider: "DRY_RUN",
      providerMessageId: simulatedId,
    });
    return {
      ok: true,
      status: "DRY_RUN",
      provider: "DRY_RUN",
      recipientPhone,
      providerMessageId: simulatedId,
    };
  }

  const components: Array<Record<string, unknown>> = [];
  if (input.bodyVariables && input.bodyVariables.length > 0) {
    components.push({
      type: "body",
      parameters: input.bodyVariables.map((value) => ({
        type: "text",
        text: String(value ?? "").slice(0, 1024),
      })),
    });
  }
  if (input.buttonUrlParam) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: input.buttonUrlParam }],
    });
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipientPhone,
    type: "template",
    template: {
      name: input.templateName,
      language: { code: languageCode },
      ...(components.length > 0 ? { components } : {}),
    },
  };

  try {
    const res = await postToMetaCloudApi(payload);
    if (!res.ok) {
      const skippedNotAllowed = isNotInAllowedListError(res.errorCode, res.error);
      const nextStatus = skippedNotAllowed ? "SKIPPED" : "FAILED";
      await persistMessageLog({
        recipientPhone,
        userId: input.userId,
        applicationId: input.applicationId,
        bulkLogId: input.bulkLogId,
        templateName: input.templateName,
        templateLanguage: languageCode,
        purpose: input.purpose,
        parameters: input.bodyVariables,
        messageBody: input.previewText,
        status: nextStatus,
        provider: "META_CLOUD",
        error: res.error,
      });
      return {
        ok: false,
        skipped: skippedNotAllowed,
        status: nextStatus,
        provider: "META_CLOUD",
        recipientPhone,
        errorCode: res.errorCode,
        error: res.error,
      };
    }

    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      bulkLogId: input.bulkLogId,
      templateName: input.templateName,
      templateLanguage: languageCode,
      purpose: input.purpose,
      parameters: input.bodyVariables,
      messageBody: input.previewText,
      status: "SENT",
      provider: "META_CLOUD",
      providerMessageId: res.messageId,
    });

    return {
      ok: true,
      status: "SENT",
      provider: "META_CLOUD",
      recipientPhone,
      providerMessageId: res.messageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error sending WhatsApp template";
    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      bulkLogId: input.bulkLogId,
      templateName: input.templateName,
      templateLanguage: languageCode,
      purpose: input.purpose,
      parameters: input.bodyVariables,
      messageBody: input.previewText,
      status: "FAILED",
      provider: "META_CLOUD",
      error: message,
    });
    return {
      ok: false,
      status: "FAILED",
      provider: "META_CLOUD",
      recipientPhone,
      error: message,
    };
  }
}

/**
 * Sends a free-form text WhatsApp message (valid within the 24-hour customer service window).
 */
export async function sendWhatsAppText(
  input: SendWhatsAppTextInput
): Promise<WhatsAppSendResult> {
  const recipientPhone = normalizePhoneToE164(input.to);
  if (!recipientPhone) {
    return {
      ok: false,
      status: "FAILED",
      provider: "DRY_RUN",
      recipientPhone: input.to,
      error: "Invalid phone number.",
    };
  }

  const config = getWhatsAppConfigStatus();
  if (config.provider === "dry_run") {
    const simulatedId = `dryrun_${crypto.randomUUID()}`;
    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      messageBody: input.body,
      status: "DRY_RUN",
      provider: "DRY_RUN",
      providerMessageId: simulatedId,
    });
    return {
      ok: true,
      status: "DRY_RUN",
      provider: "DRY_RUN",
      recipientPhone,
      providerMessageId: simulatedId,
    };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipientPhone,
    type: "text",
    text: {
      preview_url: true,
      body: input.body.slice(0, 4096),
    },
  };

  try {
    const res = await postToMetaCloudApi(payload);
    if (!res.ok) {
      const skippedNotAllowed = isNotInAllowedListError(res.errorCode, res.error);
      const nextStatus = skippedNotAllowed ? "SKIPPED" : "FAILED";
      await persistMessageLog({
        recipientPhone,
        userId: input.userId,
        applicationId: input.applicationId,
        messageBody: input.body,
        status: nextStatus,
        provider: "META_CLOUD",
        error: res.error,
      });
      return {
        ok: false,
        skipped: skippedNotAllowed,
        status: nextStatus,
        provider: "META_CLOUD",
        recipientPhone,
        errorCode: res.errorCode,
        error: res.error,
      };
    }

    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      messageBody: input.body,
      status: "SENT",
      provider: "META_CLOUD",
      providerMessageId: res.messageId,
    });

    return {
      ok: true,
      status: "SENT",
      provider: "META_CLOUD",
      recipientPhone,
      providerMessageId: res.messageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error sending WhatsApp text";
    await persistMessageLog({
      recipientPhone,
      userId: input.userId,
      applicationId: input.applicationId,
      messageBody: input.body,
      status: "FAILED",
      provider: "META_CLOUD",
      error: message,
    });
    return {
      ok: false,
      status: "FAILED",
      provider: "META_CLOUD",
      recipientPhone,
      error: message,
    };
  }
}

/**
 * Verifies Meta X-Hub-Signature-256 webhook signature when WHATSAPP_APP_SECRET is set.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
