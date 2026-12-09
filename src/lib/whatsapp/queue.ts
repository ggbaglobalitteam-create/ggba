import { prisma } from "@/lib/prisma";
import { isNotInAllowedListError } from "./client";
import { metaRequest, metaUrl } from "./meta";
import { normalizeWhatsAppPhone } from "./policy";

export async function queueWhatsAppUpdate(input: {
  event: string;
  key: string;
  userId: string;
  applicationId?: string;
  path: string;
}) {
  if (process.env.WHATSAPP_ENABLED !== "true") return;
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { firstName: true, phone: true, suspended: true },
  });
  const phone = normalizeWhatsAppPhone(user?.phone);
  if (!user || user.suspended || !phone) return;
  const consent = await prisma.whatsAppConsent.findUnique({
    where: { userId_phone_purpose: { userId: input.userId, phone, purpose: "UTILITY" } },
  });
  if (!consent?.granted) return;

  const template = await prisma.whatsAppTemplate.findFirst({
    where: { name: input.event, isSystem: true, approvalStatus: "APPROVED", category: "UTILITY" },
    orderBy: { updatedAt: "desc" },
  });
  if (!template) return;

  const base = process.env.APP_URL ?? process.env.NEXTAUTH_URL;
  if (!base) return;
  const values: Record<string, string> = {
    firstName: user.firstName,
    portalUrl: new URL(input.path, base).href,
  };
  if (template.variables.some((key) => !(key in values))) {
    throw new Error("Invalid transactional WhatsApp template mapping");
  }
  await prisma.whatsAppMessageLog.createMany({
    data: [{
      recipientPhone: phone,
      userId: input.userId,
      applicationId: input.applicationId,
      templateName: template.metaTemplateName,
      templateLanguage: template.language,
      purpose: "UTILITY",
      parameters: template.variables.map((key) => values[key]),
      dedupeKey: `${input.event}:${input.userId}:${input.key}`,
    }],
    skipDuplicates: true,
  });
}

export async function dispatchWhatsAppBatch() {
  if (process.env.WHATSAPP_ENABLED !== "true") return { processed: 0 };
  const url = metaUrl(process.env.WHATSAPP_PHONE_NUMBER_ID ?? "", "messages");
  if (!process.env.WHATSAPP_ACCESS_TOKEN) throw new Error("Meta WhatsApp access token is not configured");
  const rows = await prisma.whatsAppMessageLog.findMany({
    where: { status: "QUEUED", direction: "OUTBOUND", dedupeKey: { not: null }, nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: "asc" },
    take: 3,
  });

  for (const row of rows) {
    const claimed = await prisma.whatsAppMessageLog.updateMany({
      where: { id: row.id, status: "QUEUED", attempts: row.attempts },
      data: { status: "DISPATCHING", attempts: { increment: 1 } },
    });
    if (!claimed.count) continue;

    const user = row.userId && await prisma.user.findUnique({
      where: { id: row.userId },
      select: { role: true, phone: true, suspended: true },
    });
    const consent = row.userId && row.purpose && await prisma.whatsAppConsent.findUnique({
      where: { userId_phone_purpose: { userId: row.userId, phone: row.recipientPhone, purpose: row.purpose } },
    });
    const template = await prisma.whatsAppTemplate.findFirst({
      where: {
        metaTemplateName: row.templateName ?? "",
        language: row.templateLanguage ?? "",
        category: row.purpose ?? "",
        approvalStatus: "APPROVED",
      },
    });
    const application = row.applicationId && user && user.role === "AGENT"
      ? await prisma.application.findFirst({
        where: { id: row.applicationId, agent: { userId: row.userId ?? "" } },
        select: { id: true },
      })
      : null;
    const campaign = row.bulkLogId && await prisma.bulkWhatsAppLog.findUnique({
      where: { id: row.bulkLogId },
      select: { status: true },
    });
    if (!user || user.suspended || normalizeWhatsAppPhone(user.phone) !== row.recipientPhone
      || !consent || !consent.granted || !template || (row.applicationId && !application)
      || (row.bulkLogId && (!campaign || campaign.status === "CANCELLED"))) {
      await prisma.whatsAppMessageLog.update({ where: { id: row.id }, data: { status: "SUPPRESSED" } });
      continue;
    }

    try {
      const parameters = Array.isArray(row.parameters) ? row.parameters.map((text) => ({ type: "text", text })) : [];
      const response = await metaRequest(url, {
        messaging_product: "whatsapp",
        to: row.recipientPhone,
        type: "template",
        biz_opaque_callback_data: row.id,
        template: {
          name: template.metaTemplateName,
          language: { code: template.language },
          ...(parameters.length ? { components: [{ type: "body", parameters }] } : {}),
        },
      });
      const providerMessageId = response.data?.messages?.[0]?.id;
      if (typeof providerMessageId === "string") {
        await prisma.whatsAppMessageLog.updateMany({
          where: { id: row.id, status: "DISPATCHING" },
          data: { status: "ACCEPTED", providerMessageId },
        });
      } else {
        const metaError = response.data?.error;
        const errorText = metaError?.message
          ? `${metaError.code ? `(#${metaError.code}) ` : ""}${metaError.message}`
          : `Meta HTTP ${response.status}`;
        const skippedNotAllowed = isNotInAllowedListError(metaError?.code, errorText);
        const retry = !skippedNotAllowed && response.status === 429 && row.attempts < 3;
        await prisma.whatsAppMessageLog.updateMany({
          where: { id: row.id, status: "DISPATCHING" },
          data: {
            status: skippedNotAllowed
              ? "SKIPPED"
              : retry
                ? "QUEUED"
                : response.status >= 500
                  ? "REVIEW"
                  : "FAILED",
            error: errorText.slice(0, 1000),
            nextAttemptAt: new Date(Date.now() + 60_000 * 2 ** row.attempts),
          },
        });
      }
    } catch {
      await prisma.whatsAppMessageLog.updateMany({
        where: { id: row.id, status: "DISPATCHING" },
        data: { status: "REVIEW", error: "Provider outcome could not be determined" },
      });
    }
  }
  return { processed: rows.length };
}
