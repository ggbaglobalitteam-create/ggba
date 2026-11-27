import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

const updateTemplateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z.enum(["ANNOUNCEMENT", "REMINDER", "MARKETING", "SYSTEM", "GENERAL"]).optional(),
  subject: z.string().trim().min(3).optional(),
  body: z.string().trim().min(10).optional(),
});

export async function PUT(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const id = ctx.params.id;

  const raw = await req.json().catch(() => null);
  const parsed = updateTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  try {
    const updated = await prisma.emailTemplate.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ success: true, template: updated });
  } catch (err) {
    console.error("Failed to update email template:", err);
    return jsonError(500, "Failed to update template", "DB_ERROR");
  }
}

export async function DELETE(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const id = ctx.params.id;


  try {
    await prisma.emailTemplate.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Template deleted successfully" });
  } catch (err) {
    console.error("Failed to delete email template:", err);
    return jsonError(500, "Failed to delete template", "DB_ERROR");
  }
}
