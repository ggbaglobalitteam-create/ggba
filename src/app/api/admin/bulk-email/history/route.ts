import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  try {
    const logs = await prisma.bulkEmailLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ logs });
  } catch (err) {
    console.error("Failed to fetch bulk email logs:", err);
    return jsonError(500, "Failed to load broadcast history", "DB_ERROR");
  }
}
