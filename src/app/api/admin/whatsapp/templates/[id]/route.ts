import { NextResponse } from "next/server";
import { z } from "zod";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { isMetaConfigured, metaRequest, metaUrl } from "@/lib/whatsapp/meta";
import {
  buildMetaComponents,
  validateTemplateInput,
  whatsappTemplateInputSchema,
  type WhatsAppTemplateInput,
} from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

async function admin() {
  const session = await requireSession();
  return getSessionRole(session) === "ADMIN" ? session : null;
}

const LOCKED_STATUSES = ["APPROVED", "PENDING", "IN_APPEAL"];

function contentChanged(
  current: {
    metaTemplateName: string;
    language: string;
    category: string;
    headerText: string | null;
    body: string;
    footerText: string | null;
    variables: string[];
  },
  input: WhatsAppTemplateInput
) {
  return (
    current.metaTemplateName !== input.metaTemplateName ||
    current.language !== input.language ||
    current.category !== input.category ||
    current.headerText !== input.headerText ||
    current.body !== input.body ||
    current.footerText !== input.footerText ||
    current.variables.join(",") !== input.variables.join(",")
  );
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  if (!(await admin())) return jsonError(403, "Forbidden");

  const existing = await prisma.whatsAppTemplate.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Template not found.", "TEMPLATE_NOT_FOUND");

  const parsed = whatsappTemplateInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid template.", "INVALID_TEMPLATE");
  }
  const input = parsed.data;
  const validationError = validateTemplateInput(input);
  if (validationError) return jsonError(422, validationError, "INVALID_TEMPLATE");

  const locked = existing.metaTemplateId && LOCKED_STATUSES.includes(existing.approvalStatus ?? "");
  if (locked && contentChanged(existing, input)) {
    return jsonError(
      409,
      "This template is already with Meta. Create a new template instead of changing its content.",
      "TEMPLATE_LOCKED"
    );
  }

  if (input.metaTemplateName !== existing.metaTemplateName || input.language !== existing.language) {
    const duplicate = await prisma.whatsAppTemplate.findFirst({
      where: {
        id: { not: existing.id },
        metaTemplateName: input.metaTemplateName,
        language: input.language,
      },
    });
    if (duplicate) {
      return jsonError(409, "Another template already uses this Meta name and language.", "TEMPLATE_EXISTS");
    }
  }

  const template = await prisma.whatsAppTemplate.update({
    where: { id: existing.id },
    data: locked
      ? { name: input.name, isSystem: input.isSystem }
      : {
          ...input,
          approvalStatus: existing.approvalStatus === "REJECTED" ? "DRAFT" : existing.approvalStatus,
          rejectionReason: existing.approvalStatus === "REJECTED" ? null : existing.rejectionReason,
        },
  });

  return NextResponse.json(template);
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  if (!(await admin())) return jsonError(403, "Forbidden");

  const parsed = z
    .object({ action: z.enum(["submit", "sync"]) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid template action.", "INVALID_ACTION");

  const template = await prisma.whatsAppTemplate.findUnique({ where: { id: params.id } });
  if (!template) return jsonError(404, "Template not found.", "TEMPLATE_NOT_FOUND");

  if (!isMetaConfigured()) {
    return jsonError(
      503,
      "Meta WhatsApp is not configured. Add WHATSAPP_API_VERSION, WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN, then try again.",
      "META_NOT_CONFIGURED"
    );
  }

  if (parsed.data.action === "submit") {
    if (template.approvalStatus === "APPROVED") {
      return jsonError(409, "This template is already approved.", "ALREADY_APPROVED");
    }

    const input = whatsappTemplateInputSchema.safeParse({
      name: template.name,
      metaTemplateName: template.metaTemplateName,
      language: template.language,
      category: template.category,
      headerText: template.headerText,
      body: template.body,
      footerText: template.footerText,
      variables: template.variables,
      isSystem: template.isSystem,
    });
    if (!input.success) {
      return jsonError(422, "The saved template is incomplete.", "INVALID_TEMPLATE");
    }
    const validationError = validateTemplateInput(input.data);
    if (validationError) return jsonError(422, validationError, "INVALID_TEMPLATE");

    try {
      const url = metaUrl(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? "", "message_templates");
      const response = await metaRequest(url, {
        name: input.data.metaTemplateName,
        language: input.data.language,
        category: input.data.category,
        components: buildMetaComponents(input.data),
      });

      if (response.data?.error) {
        return jsonError(
          502,
          response.data.error.message ?? "Meta rejected the template.",
          "META_TEMPLATE_FAILED"
        );
      }

      const updated = await prisma.whatsAppTemplate.update({
        where: { id: template.id },
        data: {
          metaTemplateId: response.data?.id ? String(response.data.id) : template.metaTemplateId,
          approvalStatus: response.data?.status ? String(response.data.status).toUpperCase() : "PENDING",
          submittedAt: new Date(),
          rejectionReason: null,
        },
      });
      return NextResponse.json(updated);
    } catch (error) {
      return jsonError(
        503,
        error instanceof Error ? error.message : "Could not reach Meta.",
        "META_UNAVAILABLE"
      );
    }
  }

  // Sync pulls the latest approval status, body and rejection reason from Meta.
  try {
    const url = new URL(metaUrl(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? "", "message_templates"));
    url.searchParams.set("name", template.metaTemplateName);
    url.searchParams.set("language", template.language);
    url.searchParams.set("fields", "id,name,language,category,status,components,rejected_reason");
    const response = await metaRequest(url.href);

    if (response.data?.error) {
      return jsonError(502, response.data.error.message ?? "Could not read the template from Meta.", "META_SYNC_FAILED");
    }

    const rows = Array.isArray(response.data?.data) ? response.data.data : [];
    const remote = rows.find(
      (item: { name?: string; language?: string }) =>
        item.name === template.metaTemplateName && item.language === template.language
    );
    if (!remote) {
      return jsonError(404, "Meta did not return this template.", "TEMPLATE_NOT_ON_META");
    }

    const components = Array.isArray(remote.components) ? remote.components : [];
    const findText = (type: string) => {
      const component = components.find((item: { type?: string; text?: string }) => item.type === type);
      return typeof component?.text === "string" ? component.text : null;
    };
    const body = findText("BODY") ?? template.body;

    const updated = await prisma.whatsAppTemplate.update({
      where: { id: template.id },
      data: {
        metaTemplateId: remote.id ? String(remote.id) : template.metaTemplateId,
        category: remote.category ? String(remote.category).toUpperCase() : template.category,
        approvalStatus: remote.status ? String(remote.status).toUpperCase() : template.approvalStatus,
        rejectionReason: remote.rejected_reason ? String(remote.rejected_reason) : null,
        headerText: findText("HEADER") ?? template.headerText,
        footerText: findText("FOOTER") ?? template.footerText,
        body,
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    return jsonError(
      503,
      error instanceof Error ? error.message : "Could not reach Meta.",
      "META_UNAVAILABLE"
    );
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const template = await prisma.whatsAppTemplate.findUnique({ where: { id: params.id } });
  if (!template) return jsonError(404, "Template not found.", "TEMPLATE_NOT_FOUND");

  await prisma.whatsAppTemplate.delete({ where: { id: template.id } });
  return NextResponse.json({
    ok: true,
    remoteTemplateRetained: Boolean(template.metaTemplateId),
  });
}
