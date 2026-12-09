import { NextResponse } from "next/server";
import { z } from "zod";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { getWhatsAppConfigStatus } from "@/lib/whatsapp/client";
import { isMetaConfigured, metaRequest, metaUrl } from "@/lib/whatsapp/meta";
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  SYSTEM_TEMPLATE_EVENTS,
  WHATSAPP_VARIABLES,
  metaBodyFromComponents,
  templateBodyNumbers,
  validateTemplateInput,
  whatsappTemplateInputSchema,
} from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

async function admin() {
  const session = await requireSession();
  return getSessionRole(session) === "ADMIN" ? session : null;
}

function friendlyMetaName(metaName: string): string {
  return metaName
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function GET() {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const templates = await prisma.whatsAppTemplate.findMany({ orderBy: { updatedAt: "desc" } });
  const status = getWhatsAppConfigStatus();
  return NextResponse.json({
    templates,
    config: {
      sendingEnabled: status.sendingEnabled,
      provider: status.provider,
      metaConfigured: isMetaConfigured(),
      apiVersion: status.apiVersion,
      supportDisplay: status.supportDisplay,
      webhookVerifyTokenSet: status.webhookVerifyTokenSet,
      variables: WHATSAPP_VARIABLES,
      systemEvents: SYSTEM_TEMPLATE_EVENTS,
    },
  });
}

export async function POST(request: Request) {
  if (!(await admin())) return jsonError(403, "Forbidden");

  const raw = await request.json().catch(() => null);
  const actionParsed = z
    .object({ action: z.enum(["sync_all", "seed_defaults"]) })
    .safeParse(raw);

  if (actionParsed.success && actionParsed.data.action === "seed_defaults") {
    let createdCount = 0;
    for (const tpl of DEFAULT_WHATSAPP_TEMPLATES) {
      const existing = await prisma.whatsAppTemplate.findFirst({
        where: { metaTemplateName: tpl.metaTemplateName, language: tpl.language },
        select: { id: true },
      });
      if (!existing) {
        await prisma.whatsAppTemplate.create({
          data: {
            name: tpl.name,
            metaTemplateName: tpl.metaTemplateName,
            language: tpl.language,
            category: tpl.category,
            headerText: tpl.headerText ?? null,
            footerText: tpl.footerText ?? null,
            body: tpl.body,
            variables: tpl.variables,
            isSystem: tpl.isSystem,
            approvalStatus: "DRAFT",
          },
        });
        createdCount += 1;
      }
    }
    return NextResponse.json({ ok: true, createdCount });
  }

  if (actionParsed.success && actionParsed.data.action === "sync_all") {
    if (!isMetaConfigured()) {
      return jsonError(
        503,
        "Meta WhatsApp is not configured. Add WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN.",
        "META_NOT_CONFIGURED"
      );
    }

    const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() ?? "";
    try {
      const url = new URL(metaUrl(account, "message_templates"));
      url.searchParams.set("limit", "100");
      url.searchParams.set("fields", "id,name,language,category,status,components,rejected_reason");
      const response = await metaRequest(url.href);

      if (response.data?.error) {
        return jsonError(
          502,
          response.data.error.message ?? "Could not fetch templates from Meta.",
          "META_SYNC_FAILED"
        );
      }

      const remoteRows = Array.isArray(response.data?.data) ? response.data.data : [];
      let createdCount = 0;
      let updatedCount = 0;

      for (const item of remoteRows as Array<{
        id?: string;
        name?: string;
        language?: string;
        category?: string;
        status?: string;
        rejected_reason?: string;
        components?: Array<{ type?: string; text?: string }>;
      }>) {
        if (!item.name) continue;
        const metaTemplateName = String(item.name).trim();
        const language = String(item.language || "en_US").trim();
        const rawCategory = String(item.category || "UTILITY").toUpperCase();
        const category = rawCategory === "MARKETING" ? "MARKETING" : "UTILITY";
        const approvalStatus = item.status ? String(item.status).toUpperCase() : "APPROVED";

        const components = Array.isArray(item.components) ? item.components : [];
        const findText = (type: string) => {
          const found = components.find((c) => c.type === type);
          return typeof found?.text === "string" ? found.text : null;
        };
        const body = metaBodyFromComponents(components) ?? "Approved Meta WhatsApp template";
        const headerText = findText("HEADER");
        const footerText = findText("FOOTER");
        const numbers = templateBodyNumbers(body);

        const existing = await prisma.whatsAppTemplate.findFirst({
          where: { metaTemplateName, language },
        });

        if (existing) {
          await prisma.whatsAppTemplate.update({
            where: { id: existing.id },
            data: {
              metaTemplateId: item.id ? String(item.id) : existing.metaTemplateId,
              category,
              approvalStatus,
              rejectionReason: item.rejected_reason ? String(item.rejected_reason) : null,
              headerText: headerText ?? existing.headerText,
              footerText: footerText ?? existing.footerText,
              body,
            },
          });
          updatedCount += 1;
        } else {
          const variables = numbers.map((n) => `param_${n}`);
          await prisma.whatsAppTemplate.create({
            data: {
              name: `${friendlyMetaName(metaTemplateName)} (Meta)`,
              metaTemplateName,
              language,
              category,
              headerText,
              footerText,
              body,
              variables,
              isSystem: false,
              metaTemplateId: item.id ? String(item.id) : null,
              approvalStatus,
              rejectionReason: item.rejected_reason ? String(item.rejected_reason) : null,
            },
          });
          createdCount += 1;
        }
      }

      return NextResponse.json({
        ok: true,
        syncedCount: remoteRows.length,
        createdCount,
        updatedCount,
      });
    } catch (error) {
      return jsonError(
        503,
        error instanceof Error ? error.message : "Unable to reach Meta.",
        "META_UNAVAILABLE"
      );
    }
  }

  const parsed = whatsappTemplateInputSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid template.", "INVALID_TEMPLATE");
  }

  const input = parsed.data;
  const validationError = validateTemplateInput(input);
  if (validationError) return jsonError(422, validationError, "INVALID_TEMPLATE");

  const existing = await prisma.whatsAppTemplate.findFirst({
    where: { metaTemplateName: input.metaTemplateName, language: input.language },
  });
  if (existing) {
    return jsonError(409, "A template with this Meta name and language already exists.", "TEMPLATE_EXISTS");
  }

  const template = await prisma.whatsAppTemplate.create({
    data: {
      ...input,
      approvalStatus: "DRAFT",
    },
  });

  return NextResponse.json(template, { status: 201 });
}
