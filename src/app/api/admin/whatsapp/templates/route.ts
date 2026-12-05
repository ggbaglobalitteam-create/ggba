import { NextResponse } from "next/server";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { isMetaConfigured } from "@/lib/whatsapp/meta";
import {
  SYSTEM_TEMPLATE_EVENTS,
  WHATSAPP_VARIABLES,
  validateTemplateInput,
  whatsappTemplateInputSchema,
} from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

async function admin() {
  const session = await requireSession();
  return getSessionRole(session) === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const templates = await prisma.whatsAppTemplate.findMany({ orderBy: { updatedAt: "desc" } });
  return NextResponse.json({
    templates,
    config: {
      sendingEnabled: process.env.WHATSAPP_ENABLED === "true",
      metaConfigured: isMetaConfigured(),
      variables: WHATSAPP_VARIABLES,
      systemEvents: SYSTEM_TEMPLATE_EVENTS,
    },
  });
}

export async function POST(request: Request) {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const parsed = whatsappTemplateInputSchema.safeParse(await request.json().catch(() => null));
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
