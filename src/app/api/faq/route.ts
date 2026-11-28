import { NextResponse } from "next/server";

import { getSessionRole, requireSession } from "@/lib/api/routeUtils";
import { toFaqEntry } from "@/lib/ai/faqValidation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Published Q&A for the caller's audience. No session means PUBLIC only. */
export async function GET() {
  const session = await requireSession();
  const role = getSessionRole(session);

  const items = await prisma.faqItem.findMany({
    where: {
      isPublished: true,
      audience: role ? { in: ["PUBLIC", role] } : "PUBLIC",
    },
    orderBy: [{ sortOrder: "asc" }, { question: "asc" }],
  });

  return NextResponse.json(
    { items: items.map(toFaqEntry) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
