import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import {
  isMissingWhatsAppTableError,
  normalizePhoneToE164,
  sendWhatsAppTemplate,
} from "@/lib/whatsapp/client";
import { renderWhatsAppTemplatePreview } from "@/lib/whatsapp/templates";

const bulkWhatsAppSchema = z.object({
  audience: z
    .enum(["ALL_USERS", "ALL_AGENTS", "APPROVED_AGENTS", "ALL_APPLICANTS", "CUSTOM"])
    .default("ALL_AGENTS"),
  customPhones: z.string().optional().default(""),
  metaTemplateName: z.string().trim().min(2, "Meta template name is required"),
  language: z.string().trim().min(2).max(10).default("en"),
  bodyPreview: z.string().trim().optional().default(""),
  variables: z.array(z.string()).optional().default([]),
  isTest: z.boolean().default(false),
  testPhone: z.string().optional(),
});

function getPortalUrl(): string {
  const url =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";
  return url.replace(/\/+$/, "");
}

function resolveVariablesForRecipient(
  rawVars: string[],
  recipient: { firstName: string; name: string; companyName?: string },
  portalUrl: string
): string[] {
  return rawVars.map((v) =>
    v
      .replace(/\{\{\s*firstName\s*\}\}/gi, recipient.firstName || "Partner")
      .replace(/\{\{\s*name\s*\}\}/gi, recipient.name || "Partner")
      .replace(/\{\{\s*companyName\s*\}\}/gi, recipient.companyName || "Partner Agency")
      .replace(/\{\{\s*portalUrl\s*\}\}/gi, portalUrl)
  );
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = bulkWhatsAppSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  const {
    audience,
    customPhones,
    metaTemplateName,
    language,
    bodyPreview,
    variables,
    isTest,
    testPhone,
  } = parsed.data;

  const portalUrl = getPortalUrl();

  // 1. Test Mode
  if (isTest) {
    const normalized = normalizePhoneToE164(testPhone);
    if (!normalized) {
      return jsonError(
        400,
        "Enter a valid test phone number with country code (e.g. +15550001234).",
        "VALIDATION_ERROR"
      );
    }

    const resolvedVars = resolveVariablesForRecipient(
      variables,
      { firstName: "Partner", name: "Sample Partner", companyName: "GGBA Test Agency" },
      portalUrl
    );
    const preview = bodyPreview
      ? renderWhatsAppTemplatePreview(bodyPreview, resolvedVars)
      : undefined;

    const res = await sendWhatsAppTemplate({
      to: normalized,
      templateName: metaTemplateName,
      languageCode: language,
      bodyVariables: resolvedVars,
      previewText: preview,
    });

    if (!res.ok) {
      return jsonError(500, res.error || "Failed to send test WhatsApp message", "SEND_FAILED");
    }

    return NextResponse.json({
      success: true,
      isTest: true,
      status: res.status,
      provider: res.provider,
      sentTo: `+${res.recipientPhone}`,
      message:
        res.status === "DRY_RUN"
          ? `Test WhatsApp simulated (Dry-Run mode) for +${res.recipientPhone}`
          : `Test WhatsApp sent to +${res.recipientPhone}`,
    });
  }

  // 2. Resolve audience recipients (excluding ADMIN users)
  type Recipient = {
    userId?: string;
    phone: string;
    name: string;
    firstName: string;
    companyName?: string;
  };
  const recipientMap = new Map<string, Recipient>();
  let skippedInvalidPhones = 0;

  if (audience === "CUSTOM") {
    const entries = customPhones
      .split(/[\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    for (const rawPhone of entries) {
      const normalized = normalizePhoneToE164(rawPhone);
      if (!normalized) {
        skippedInvalidPhones += 1;
        continue;
      }
      if (!recipientMap.has(normalized)) {
        recipientMap.set(normalized, {
          phone: normalized,
          name: "Valued Partner",
          firstName: "Partner",
        });
      }
    }
  } else {
    const where: Record<string, unknown> = {
      suspended: false,
      phone: { not: null },
    };

    if (audience === "ALL_USERS") {
      where.role = { not: "ADMIN" };
    } else if (audience === "ALL_AGENTS") {
      where.role = "AGENT";
    } else if (audience === "APPROVED_AGENTS") {
      where.role = "AGENT";
      where.agent = { status: "APPROVED" };
    } else if (audience === "ALL_APPLICANTS") {
      where.role = "APPLICANT";
    }

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        agent: { select: { companyName: true } },
      },
    });

    for (const u of users) {
      const normalized = normalizePhoneToE164(u.phone);
      if (!normalized) {
        skippedInvalidPhones += 1;
        continue;
      }
      if (!recipientMap.has(normalized)) {
        const fullName = `${u.firstName} ${u.lastName}`.trim() || "Partner";
        recipientMap.set(normalized, {
          userId: u.id,
          phone: normalized,
          name: fullName,
          firstName: u.firstName || "Partner",
          companyName: u.agent?.companyName || undefined,
        });
      }
    }
  }

  const recipients = Array.from(recipientMap.values());
  if (recipients.length === 0) {
    return jsonError(
      400,
      "No valid recipient phone numbers found (ensure phone numbers include country code).",
      "NO_RECIPIENTS"
    );
  }

  let bulkLogId: string | undefined;
  try {
    const createdLog = await prisma.bulkWhatsAppLog.create({
      data: {
        templateName: metaTemplateName,
        targetAudience: audience,
        recipientCount: recipients.length,
        sentCount: 0,
        failedCount: 0,
        status: "QUEUED",
        sentByEmail: session.user?.email || null,
      },
    });
    bulkLogId = createdLog.id;
  } catch (err) {
    if (!isMissingWhatsAppTableError(err)) {
      console.error("[bulk-whatsapp] Failed to create bulk log:", err);
    }
  }

  let sentCount = 0;
  let skippedNotAllowedCount = 0;
  let failedCount = 0;
  let sawDryRun = false;
  const skippedNumbers: string[] = [];
  const errors: Array<{ phone: string; error: string }> = [];

  for (const r of recipients) {
    const resolvedVars = resolveVariablesForRecipient(variables, r, portalUrl);
    const preview = bodyPreview
      ? renderWhatsAppTemplatePreview(bodyPreview, resolvedVars)
      : undefined;

    const res = await sendWhatsAppTemplate({
      to: r.phone,
      templateName: metaTemplateName,
      languageCode: language,
      bodyVariables: resolvedVars,
      previewText: preview,
      userId: r.userId,
      bulkLogId,
    });

    if (res.ok) {
      sentCount += 1;
      if (res.status === "DRY_RUN") sawDryRun = true;
    } else if (res.skipped || res.status === "SKIPPED") {
      skippedNotAllowedCount += 1;
      skippedNumbers.push(`+${r.phone}`);
    } else {
      failedCount += 1;
      errors.push({
        phone: `+${r.phone}`,
        error: res.error || "Unknown send error",
      });
    }
  }

  const finalStatus =
    failedCount === recipients.length
      ? "FAILED"
      : sentCount === 0 && skippedNotAllowedCount > 0 && failedCount === 0
        ? "SKIPPED"
        : sawDryRun
          ? "DRY_RUN"
          : failedCount > 0
            ? "PARTIAL"
            : "SENT";

  if (bulkLogId) {
    try {
      await prisma.bulkWhatsAppLog.update({
        where: { id: bulkLogId },
        data: { sentCount, failedCount, status: finalStatus },
      });
    } catch {
      // Best effort
    }
  }

  if (finalStatus === "FAILED") {
    return NextResponse.json(
      {
        success: false,
        status: finalStatus,
        recipientCount: recipients.length,
        sentCount,
        skippedNotAllowedCount,
        failedCount,
        skippedInvalidPhones,
        error: errors[0]
          ? `${errors[0].phone}: ${errors[0].error}`
          : "All WhatsApp sends failed.",
        errors: errors.slice(0, 10),
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    status: finalStatus,
    recipientCount: recipients.length,
    sentCount,
    skippedNotAllowedCount,
    failedCount,
    skippedInvalidPhones,
    ...(skippedNumbers.length > 0 ? { skippedNumbers: skippedNumbers.slice(0, 20) } : {}),
    ...(errors.length > 0 ? { errors: errors.slice(0, 10) } : {}),
  });
}
