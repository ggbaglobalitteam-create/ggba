import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { notifyAgentOnApplicationEvent } from "@/lib/services/agentNotificationService";

export async function PATCH(_req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const id = ctx.params.id;
  const updated = await prisma.payment.update({
    where: { id },
    data: { status: "COMPLETED" },
  });

  notifyAgentOnApplicationEvent({
    applicationId: updated.applicationId,
    title: "Payment Confirmed",
    summary: `Payment of ${updated.currency} ${updated.amount.toString()} via ${updated.method} has been marked COMPLETED.`,
    notificationType: "SYSTEM",
    portalPath: `/portal/agent/applicants/${updated.applicationId}`,
  }).catch((err) => console.error("Agent payment confirmation alert error:", err));

  return NextResponse.json(updated);
}

