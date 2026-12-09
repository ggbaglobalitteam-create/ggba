import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import {
  getWhatsAppConfigStatus,
  isMissingWhatsAppTableError,
} from "@/lib/whatsapp/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const configStatus = getWhatsAppConfigStatus();

  try {
    const [logs, messageLogs] = await Promise.all([
      prisma.bulkWhatsAppLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.whatsAppMessageLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return NextResponse.json({
      configStatus,
      logs,
      messageLogs,
    });
  } catch (err) {
    if (isMissingWhatsAppTableError(err)) {
      return NextResponse.json({
        configStatus,
        logs: [],
        messageLogs: [],
        migrationPending: true,
      });
    }
    console.error("Failed to fetch WhatsApp history:", err);
    return jsonError(500, "Failed to load WhatsApp logs", "DB_ERROR");
  }
}
