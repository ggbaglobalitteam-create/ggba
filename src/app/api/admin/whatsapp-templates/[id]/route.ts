import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

const updateTemplateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  metaTemplateName: z
    .string()
    .trim()
    .min(2)
    .regex(/^[a-z0-9_]+$/, "Meta template key must be lowercase letters, numbers, and underscores")
    .optional(),
  language: z.string().trim().min(2).max(10).optional(),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).optional(),
  body: z.string().trim().min(5).optional(),
  variables: z.array(z.string().trim().min(1)).optional(),
});

export async function PUT(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = updateTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  try {
    const updated = await prisma.whatsAppTemplate.update({
      where: { id: ctx.params.id },
      data: parsed.data,
    });
    return NextResponse.json({ success: true, template: updated });
  } catch (err) {
    console.error("Failed to update WhatsApp template:", err);
    return jsonError(500, "Failed to update template", "DB_ERROR");
  }
}

export async function DELETE(_req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  try {
    await prisma.whatsAppTemplate.delete({ where: { id: ctx.params.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Failed to delete WhatsApp template:", err);
    return jsonError(500, "Failed to delete template", "DB_ERROR");
  }
}
