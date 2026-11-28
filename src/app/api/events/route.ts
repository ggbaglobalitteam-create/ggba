import { NextResponse } from "next/server";

import { toGlobalEvent } from "@/lib/globalEvents";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Published global events, newest first unless an admin set an explicit order. */
export async function GET() {
  const rows = await prisma.globalEvent.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { startsAt: "desc" }, { createdAt: "desc" }],
    take: 100,
  });

  return NextResponse.json(
    { items: rows.map(toGlobalEvent) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
