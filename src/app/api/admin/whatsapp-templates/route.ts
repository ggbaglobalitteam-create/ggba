import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { isMissingWhatsAppTableError } from "@/lib/whatsapp/client";
import { DEFAULT_WHATSAPP_TEMPLATES } from "@/lib/whatsapp/templates";

const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Template name is required"),
  metaTemplateName: z
    .string()
    .trim()
    .min(2, "Meta template key is required")
    .regex(/^[a-z0-9_]+$/, "Meta template key must be lowercase letters, numbers, and underscores"),
  language: z.string().trim().min(2).max(10).default("en"),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
  body: z.string().trim().min(5, "Template body is required"),
  variables: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  try {
    let templates = await prisma.whatsAppTemplate.findMany({
      orderBy: { createdAt: "asc" },
    });

    if (templates.length === 0) {
      for (const tpl of DEFAULT_WHATSAPP_TEMPLATES) {
        const exists = await prisma.whatsAppTemplate.findFirst({
          where: { metaTemplateName: tpl.metaTemplateName, language: tpl.language },
          select: { id: true },
        });
        if (!exists) {
          await prisma.whatsAppTemplate.create({
            data: {
              name: tpl.name,
              metaTemplateName: tpl.metaTemplateName,
              language: tpl.language,
              category: tpl.category,
              body: tpl.body,
              variables: tpl.variables,
              isSystem: false,
            },
          });
        }
      }
      templates = await prisma.whatsAppTemplate.findMany({
        orderBy: { createdAt: "asc" },
      });
    }

    return NextResponse.json({ templates });
  } catch (err) {
    if (isMissingWhatsAppTableError(err)) {
      return NextResponse.json({
        templates: DEFAULT_WHATSAPP_TEMPLATES.map((tpl, idx) => ({
          id: `default-${idx}`,
          ...tpl,
          isSystem: true,
        })),
        migrationPending: true,
      });
    }
    console.error("Failed to fetch WhatsApp templates:", err);
    return jsonError(500, "Failed to load WhatsApp templates", "DB_ERROR");
  }
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = createTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  try {
    const created = await prisma.whatsAppTemplate.create({
      data: {
        ...parsed.data,
        isSystem: false,
      },
    });
    return NextResponse.json({ success: true, template: created }, { status: 201 });
  } catch (err) {
    console.error("Failed to create WhatsApp template:", err);
    return jsonError(500, "Failed to save WhatsApp template", "DB_ERROR");
  }
}
