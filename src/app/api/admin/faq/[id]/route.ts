import { NextRequest, NextResponse } from "next/server";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { faqPatchSchema, toFaqEntry } from "@/lib/ai/faqValidation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await requireSession();
  if (!session) return { error: jsonError(401, "Unauthorized", "UNAUTHORIZED") };
  if (getSessionRole(session) !== "ADMIN") {
    return { error: jsonError(403, "Forbidden", "FORBIDDEN") };
  }
  return { session };
}

function isDuplicate(error: unknown) {
  return (error as { code?: string } | null)?.code === "P2002";
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = faqPatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid update", "INVALID_BODY");
  }

  const existing = await prisma.faqItem.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Entry not found", "FAQ_NOT_FOUND");

  try {
    const item = await prisma.faqItem.update({
      where: { id: params.id },
      data: parsed.data,
    });
    return NextResponse.json({ item: toFaqEntry(item) });
  } catch (error) {
    if (isDuplicate(error)) {
      return jsonError(409, "That question already exists for this audience", "DUPLICATE_FAQ");
    }
    throw error;
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const existing = await prisma.faqItem.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Entry not found", "FAQ_NOT_FOUND");

  await prisma.faqItem.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
