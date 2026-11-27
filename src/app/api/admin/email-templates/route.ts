import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { DEFAULT_EMAIL_TEMPLATES } from "@/lib/email/templateEngine";

const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Template name is required"),
  category: z.enum(["ANNOUNCEMENT", "REMINDER", "MARKETING", "SYSTEM", "GENERAL"]).default("GENERAL"),
  subject: z.string().trim().min(3, "Subject line is required"),
  body: z.string().trim().min(10, "Email body must have at least 10 characters"),
});

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  try {
    let templates = await prisma.emailTemplate.findMany({
      orderBy: { createdAt: "asc" },
    });

    // If database is empty, seed all default templates so they live in the DB and are 100% editable
    if (templates.length === 0) {
      for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
        await prisma.emailTemplate.create({
          data: {
            name: tpl.name,
            category: tpl.category,
            subject: tpl.subject,
            body: tpl.body,
            isSystem: false, // Stored in database, can be edited and deleted by admin
          },
        });
      }
      templates = await prisma.emailTemplate.findMany({
        orderBy: { createdAt: "asc" },
      });
    }

    return NextResponse.json({ templates });
  } catch (err) {
    console.error("Failed to fetch email templates:", err);
    return jsonError(500, "Failed to load templates", "DB_ERROR");
  }
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = createTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  const { name, category, subject, body } = parsed.data;

  try {
    const created = await prisma.emailTemplate.create({
      data: {
        name,
        category,
        subject,
        body,
        isSystem: false,
      },
    });

    return NextResponse.json({ success: true, template: created }, { status: 201 });
  } catch (err) {
    console.error("Failed to create email template:", err);
    return jsonError(500, "Failed to save template", "DB_ERROR");
  }
}
