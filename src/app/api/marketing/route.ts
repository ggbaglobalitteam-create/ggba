import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { jsonError, requireSession, getSessionRole } from "@/lib/api/routeUtils";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["AGENT", "ADMIN"]);

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  const role = getSessionRole(session);
  if (!role || !ALLOWED_ROLES.has(role)) return jsonError(403, "Forbidden", "FORBIDDEN");

  const params = request.nextUrl.searchParams;
  const category = params.get("category")?.toUpperCase();
  const country = params.get("country")?.trim();
  const search = params.get("q")?.trim();

  const items = await prisma.marketingAsset.findMany({
    where: {
      isPublished: true,
      ...(category && category !== "ALL" ? { category } : {}),
      ...(country && country !== "ALL" ? { country } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ category: "asc" }, { createdAt: "desc" }],
    take: 200,
  });

  return NextResponse.json({ items });
}
