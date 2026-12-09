import { NextResponse } from "next/server";
import { z } from "zod";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import {
  getWhatsAppConfigStatus,
  sendWhatsAppTemplate,
} from "@/lib/whatsapp/client";
import { metaRequest, metaUrl } from "@/lib/whatsapp/meta";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/policy";
import { renderWhatsAppTemplatePreview } from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

const templateSchema = z.object({
  action: z.literal("template"),
  name: z.string().trim().min(1).max(100),
  metaTemplateName: z.string().regex(/^[a-z0-9_]+$/).max(100),
  language: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
  variables: z.array(z.enum(["firstName", "portalUrl"])).max(10),
  isSystem: z.boolean().default(false),
});

const testSendSchema = z.object({
  action: z.literal("test"),
  templateId: z.string().min(1),
  testPhone: z.string().min(4),
  paramValues: z.array(z.string()).optional().default([]),
});

const batchSchema = z.object({
  action: z.enum(["preview", "send"]),
  id: z.string().uuid(),
  templateId: z.string().min(1),
  audience: z.enum([
    "APPROVED_AGENTS",
    "ALL_AGENTS",
    "ALL_APPLICANTS",
    "ALL_USERS",
    "CUSTOM",
  ]),
  customPhones: z.string().optional().default(""),
  respectConsent: z.boolean().optional().default(true),
  dispatchMode: z.enum(["immediate", "queue"]).optional().default("immediate"),
  paramValues: z.array(z.string()).optional().default([]),
});

async function admin() {
  const session = await requireSession();
  return getSessionRole(session) === "ADMIN" ? session : null;
}

function getPortalBaseUrl(): string {
  const raw =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";
  return raw.replace(/\/+$/, "");
}

function resolveTemplateParameters(
  templateVariables: string[],
  customParamValues: string[],
  recipient: { firstName: string; name: string },
  portalBaseUrl: string
): string[] {
  const count = Math.max(templateVariables.length, customParamValues.length);
  const portalUrl = `${portalBaseUrl}/portal`;
  const result: string[] = [];

  for (let i = 0; i < count; i++) {
    const rawCustom = customParamValues[i];
    const key = templateVariables[i] || "";

    if (rawCustom !== undefined && rawCustom.trim() !== "") {
      result.push(
        rawCustom
          .replace(/\{\{\s*firstName\s*\}\}/gi, recipient.firstName || "Partner")
          .replace(/\{\{\s*name\s*\}\}/gi, recipient.name || "Partner")
          .replace(/\{\{\s*portalUrl\s*\}\}/gi, portalUrl)
      );
    } else if (key === "firstName" || key.toLowerCase().includes("name")) {
      result.push(recipient.firstName || "Partner");
    } else if (key === "portalUrl" || key.toLowerCase().includes("url")) {
      result.push(portalUrl);
    } else {
      result.push(`Update ${i + 1}`);
    }
  }
  return result;
}

export async function GET() {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const [templates, campaigns, recent] = await Promise.all([
    prisma.whatsAppTemplate.findMany({ orderBy: { updatedAt: "desc" } }),
    prisma.bulkWhatsAppLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.whatsAppMessageLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      select: {
        id: true,
        recipientPhone: true,
        direction: true,
        status: true,
        templateName: true,
        messageBody: true,
        createdAt: true,
        applicationId: true,
        error: true,
      },
    }),
  ]);

  const counts = campaigns.length
    ? await prisma.whatsAppMessageLog.groupBy({
        by: ["bulkLogId", "status"],
        where: { bulkLogId: { in: campaigns.map((campaign) => campaign.id) } },
        _count: { _all: true },
      })
    : [];

  return NextResponse.json({
    templates,
    campaigns,
    counts,
    recent,
    configStatus: getWhatsAppConfigStatus(),
  });
}

export async function POST(request: Request) {
  const session = await admin();
  if (!session) return jsonError(403, "Forbidden");

  const input = await request.json().catch(() => null);

  // 1. Legacy/direct single Meta template link action
  const mapped = templateSchema.safeParse(input);
  if (mapped.success) {
    const { action, ...mapping } = mapped.data;
    void action;
    const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? "";
    try {
      const url = new URL(metaUrl(account, "message_templates"));
      url.searchParams.set("name", mapping.metaTemplateName);
      url.searchParams.set("language", mapping.language);
      url.searchParams.set("fields", "name,language,category,status,components");
      const response = await metaRequest(url.href);
      const remote =
        Array.isArray(response.data?.data) &&
        response.data.data.find(
          (item: { name: string; language: string }) =>
            item.name === mapping.metaTemplateName && item.language === mapping.language
        );
      if (!remote || !["UTILITY", "MARKETING"].includes(remote.category)) {
        return jsonError(422, "No matching utility or marketing template was returned by Meta.");
      }
      const body =
        remote.components?.find((item: { type: string }) => item.type === "BODY")?.text ?? "";
      const numbered = new Set(
        Array.from(String(body).matchAll(/\{\{(\d+)\}\}/g), (match) => match[1])
      );
      if (
        numbered.size !== mapping.variables.length ||
        remote.components?.some(
          (item: { type: string; format?: string; buttons?: Array<{ url?: string }> }) =>
            (item.type === "HEADER" && (item.format !== "TEXT" || /\{\{/.test(JSON.stringify(item)))) ||
            item.buttons?.some((button) => button.url?.includes("{{"))
        )
      ) {
        return jsonError(
          422,
          "Select a template with compatible positional body variables and static buttons."
        );
      }
      const existing = await prisma.whatsAppTemplate.findFirst({
        where: {
          name: mapping.name,
          metaTemplateName: mapping.metaTemplateName,
          language: mapping.language,
        },
      });
      const data = { ...mapping, body, category: remote.category, approvalStatus: remote.status };
      const template = existing
        ? await prisma.whatsAppTemplate.update({ where: { id: existing.id }, data })
        : await prisma.whatsAppTemplate.create({ data });
      return NextResponse.json(template);
    } catch {
      return jsonError(503, "Unable to synchronize the template. Verify Meta configuration.");
    }
  }

  // 2. Single-Number 1-Click Test Send (works in Live or Dry-Run without needing consent)
  const testParsed = testSendSchema.safeParse(input);
  if (testParsed.success) {
    const { templateId, testPhone, paramValues } = testParsed.data;
    const normalized = normalizeWhatsAppPhone(testPhone);
    if (!normalized) {
      return jsonError(
        400,
        "Enter a valid phone number with country code (e.g. +919915769377).",
        "VALIDATION_ERROR"
      );
    }

    const template = await prisma.whatsAppTemplate.findUnique({ where: { id: templateId } });
    if (!template) return jsonError(404, "Template not found.", "TEMPLATE_NOT_FOUND");

    const configStatus = getWhatsAppConfigStatus();
    if (configStatus.provider === "meta" && template.approvalStatus !== "APPROVED") {
      return jsonError(
        409,
        `Template "${template.metaTemplateName}" is "${template.approvalStatus || "DRAFT"}" on Meta. Select an APPROVED template or sync status first.`,
        "TEMPLATE_NOT_APPROVED"
      );
    }

    const portalBaseUrl = getPortalBaseUrl();
    const resolvedVars = resolveTemplateParameters(
      template.variables,
      paramValues,
      { firstName: "Partner", name: "Sample Partner" },
      portalBaseUrl
    );
    const preview = renderWhatsAppTemplatePreview(template.body, resolvedVars);

    const res = await sendWhatsAppTemplate({
      to: normalized,
      templateName: template.metaTemplateName,
      languageCode: template.language,
      bodyVariables: resolvedVars,
      previewText: preview,
      purpose: template.category,
    });

    if (!res.ok) {
      return jsonError(
        res.skipped ? 400 : 502,
        res.error || "Failed to send test WhatsApp message.",
        res.skipped ? "SANDBOX_NOT_ALLOWED" : "SEND_FAILED"
      );
    }

    return NextResponse.json({
      ok: true,
      status: res.status,
      provider: res.provider,
      sentTo: `+${res.recipientPhone}`,
      message:
        res.status === "DRY_RUN"
          ? `Test WhatsApp simulated (Dry-Run) for +${res.recipientPhone}`
          : `Test WhatsApp sent to +${res.recipientPhone}`,
    });
  }

  // 3. Bulk Preview or Campaign Dispatch (Immediate or Queued)
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return jsonError(400, "Invalid WhatsApp operation.");

  const {
    action,
    id,
    templateId,
    audience,
    customPhones,
    respectConsent,
    dispatchMode,
    paramValues,
  } = parsed.data;

  const template = await prisma.whatsAppTemplate.findUnique({ where: { id: templateId } });
  if (!template) return jsonError(404, "Template not found.");

  const configStatus = getWhatsAppConfigStatus();
  if (action === "send" && configStatus.provider === "meta" && template.approvalStatus !== "APPROVED") {
    return jsonError(409, "Choose a Meta-approved template before sending live.");
  }

  type RecipientEntry = { userId?: string; firstName: string; name: string; phone: string };
  const recipients = new Map<string, RecipientEntry>();
  let totalMatched = 0;

  if (audience === "CUSTOM") {
    const rawList = customPhones
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    totalMatched = rawList.length;
    for (const rawPhone of rawList) {
      const phone = normalizeWhatsAppPhone(rawPhone);
      if (phone && !recipients.has(phone)) {
        recipients.set(phone, { firstName: "Partner", name: "Partner", phone });
      }
    }
  } else {
    const where: Record<string, unknown> = {
      suspended: false,
      phone: { not: null },
    };
    if (audience === "ALL_USERS") {
      where.role = { not: "ADMIN" };
    } else if (audience === "ALL_APPLICANTS") {
      where.role = "APPLICANT";
    } else {
      where.role = "AGENT";
      if (audience === "APPROVED_AGENTS") {
        where.agent = { status: "APPROVED" };
      }
    }

    const users = await prisma.user.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, phone: true },
    });
    totalMatched = users.length;

    const enforceOptIn = respectConsent;
    const consents = await prisma.whatsAppConsent.findMany({
      where: { purpose: template.category },
      select: { userId: true, phone: true, granted: true },
    });
    const allowedSet = enforceOptIn
      ? new Set(consents.filter((c) => c.granted).map((c) => `${c.userId}:${c.phone}`))
      : null;
    const optedOutSet = new Set(
      consents.filter((c) => !c.granted).map((c) => `${c.userId}:${c.phone}`)
    );

    for (const user of users) {
      const phone = normalizeWhatsAppPhone(user.phone);
      if (!phone) continue;
      const key = `${user.id}:${phone}`;
      if (optedOutSet.has(key)) continue;
      if (allowedSet && !allowedSet.has(key)) continue;
      if (!recipients.has(phone)) {
        recipients.set(phone, {
          userId: user.id,
          firstName: user.firstName || "Partner",
          name: `${user.firstName} ${user.lastName}`.trim() || "Partner",
          phone,
        });
      }
    }
  }

  if (action === "preview") {
    return NextResponse.json({
      eligible: recipients.size,
      excluded: Math.max(0, totalMatched - recipients.size),
    });
  }

  if (recipients.size === 0) {
    return jsonError(
      400,
      respectConsent && audience !== "CUSTOM"
        ? "No eligible recipients found (check phone country codes and user WhatsApp consent opt-in, or uncheck 'Require opt-in consent' for Utility/test sends)."
        : "No valid recipient phone numbers found (ensure phone numbers include country code).",
      "NO_RECIPIENTS"
    );
  }

  const configuredLimit = Number(process.env.WHATSAPP_CAMPAIGN_LIMIT ?? 500);
  if (Number.isSafeInteger(configuredLimit) && configuredLimit >= 1 && recipients.size > configuredLimit) {
    return jsonError(
      400,
      `Campaign has ${recipients.size} recipients, exceeding WHATSAPP_CAMPAIGN_LIMIT (${configuredLimit}).`,
      "LIMIT_EXCEEDED"
    );
  }

  const portalBaseUrl = getPortalBaseUrl();

  // Queue Mode (for Cron batch processor /api/cron/whatsapp)
  if (dispatchMode === "queue") {
    const campaign = await prisma.$transaction(async (tx) => {
      const created = await tx.bulkWhatsAppLog.createMany({
        data: [
          {
            id,
            templateName: template.metaTemplateName,
            targetAudience: audience,
            status: "QUEUED",
            recipientCount: recipients.size,
            sentByEmail: session.user?.email,
          },
        ],
        skipDuplicates: true,
      });
      if (created.count) {
        await tx.whatsAppMessageLog.createMany({
          data: Array.from(recipients.values()).map((r) => ({
            userId: r.userId ?? null,
            recipientPhone: r.phone,
            bulkLogId: id,
            dedupeKey: `CAMPAIGN:${id}:${r.phone}`,
            templateName: template.metaTemplateName,
            templateLanguage: template.language,
            purpose: template.category,
            parameters: resolveTemplateParameters(
              template.variables,
              paramValues,
              r,
              portalBaseUrl
            ),
          })),
        });
      }
      return tx.bulkWhatsAppLog.findUniqueOrThrow({ where: { id } });
    });
    return NextResponse.json({ ...campaign, mode: "queue" }, { status: 202 });
  }

  // Immediate Mode (sends immediately, gracefully skipping #131030 sandbox restrictions)
  const createdCampaign = await prisma.bulkWhatsAppLog.create({
    data: {
      id,
      templateName: template.metaTemplateName,
      targetAudience: audience,
      status: "QUEUED",
      recipientCount: recipients.size,
      sentByEmail: session.user?.email,
    },
  });

  let sentCount = 0;
  let skippedNotAllowedCount = 0;
  let failedCount = 0;
  let sawDryRun = false;
  const skippedNumbers: string[] = [];
  const errors: Array<{ phone: string; error: string }> = [];

  for (const r of Array.from(recipients.values())) {
    const resolvedVars = resolveTemplateParameters(
      template.variables,
      paramValues,
      r,
      portalBaseUrl
    );
    const preview = renderWhatsAppTemplatePreview(template.body, resolvedVars);

    const res = await sendWhatsAppTemplate({
      to: r.phone,
      templateName: template.metaTemplateName,
      languageCode: template.language,
      bodyVariables: resolvedVars,
      previewText: preview,
      userId: r.userId,
      bulkLogId: createdCampaign.id,
      purpose: template.category,
    });

    if (res.ok) {
      sentCount += 1;
      if (res.status === "DRY_RUN") sawDryRun = true;
    } else if (res.skipped || res.status === "SKIPPED") {
      skippedNotAllowedCount += 1;
      skippedNumbers.push(`+${r.phone}`);
    } else {
      failedCount += 1;
      errors.push({ phone: `+${r.phone}`, error: res.error || "Send failed" });
    }
  }

  const finalStatus =
    failedCount === recipients.size
      ? "FAILED"
      : sentCount === 0 && skippedNotAllowedCount > 0 && failedCount === 0
        ? "SKIPPED"
        : sawDryRun
          ? "DRY_RUN"
          : failedCount > 0
            ? "PARTIAL"
            : "SENT";

  await prisma.bulkWhatsAppLog.update({
    where: { id: createdCampaign.id },
    data: { sentCount, failedCount, status: finalStatus },
  });

  if (finalStatus === "FAILED") {
    return NextResponse.json(
      {
        error: errors[0] ? `${errors[0].phone}: ${errors[0].error}` : "All WhatsApp sends failed.",
        status: finalStatus,
        recipientCount: recipients.size,
        sentCount,
        skippedNotAllowedCount,
        failedCount,
        errors: errors.slice(0, 10),
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    mode: "immediate",
    id: createdCampaign.id,
    status: finalStatus,
    recipientCount: recipients.size,
    sentCount,
    skippedNotAllowedCount,
    failedCount,
    skippedNumbers: skippedNumbers.slice(0, 20),
    errors: errors.slice(0, 10),
  });
}

export async function PATCH(request: Request) {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const parsed = z.object({ id: z.string().min(1) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid campaign.");
  const { id } = parsed.data;
  await prisma.$transaction([
    prisma.bulkWhatsAppLog.updateMany({ where: { id, status: "QUEUED" }, data: { status: "CANCELLED" } }),
    prisma.whatsAppMessageLog.updateMany({
      where: { bulkLogId: id, status: "QUEUED" },
      data: { status: "SUPPRESSED" },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
