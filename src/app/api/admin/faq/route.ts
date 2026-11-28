import { NextRequest, NextResponse } from "next/server";

import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { faqCreateSchema, toFaqEntry } from "@/lib/ai/faqValidation";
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

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const items = await prisma.faqItem.findMany({
    orderBy: [{ audience: "asc" }, { sortOrder: "asc" }, { question: "asc" }],
  });
  return NextResponse.json({ items: items.map(toFaqEntry) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = faqCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid entry", "INVALID_BODY");
  }

  try {
    const item = await prisma.faqItem.create({
      data: {
        ...parsed.data,
        links: parsed.data.links,
        createdBy: getSessionUserId(auth.session),
      },
    });
    return NextResponse.json({ item: toFaqEntry(item) }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) {
      return jsonError(409, "That question already exists for this audience", "DUPLICATE_FAQ");
    }
    throw error;
  }
}
