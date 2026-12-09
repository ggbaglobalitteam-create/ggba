import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { lockPartnerWallet } from "@/lib/gamification/partnerWallet";
import { membershipQuote, tierByKey } from "@/lib/gamification/tiers";
import { prisma } from "@/lib/prisma";

const queue = {
  agent: { select: { companyName: true, user: { select: { email: true } } } },
} as const;

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const [orders, rewards, memberships] = await Promise.all([
    prisma.partnerOrder.findMany({ where: { confirmedAt: null, cancelledAt: null }, include: queue, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.partnerReward.findMany({ where: { fulfilledAt: null }, include: queue, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.partnerMembership.findMany({
      where: { expiresAt: { gt: new Date() }, agent: { status: "APPROVED" } },
      include: queue,
      orderBy: { expiresAt: "asc" },
    }),
  ]);
  return NextResponse.json({ orders, rewards, memberships });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CONFIRM"), id: z.string().min(1), paymentReference: z.string().trim().min(1).max(150) }),
  z.object({ action: z.literal("CANCEL"), id: z.string().min(1) }),
  z.object({ action: z.literal("FULFILL"), id: z.uuid() }),
]);

export async function PATCH(req: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid partner rewards request", "VALIDATION_ERROR");
  const request = parsed.data;
  if (request.action === "FULFILL") {
    await prisma.partnerReward.updateMany({ where: { id: request.id, fulfilledAt: null }, data: { fulfilledAt: new Date() } });
    return NextResponse.json({ ok: true });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.partnerOrder.findUnique({ where: { id: request.id }, select: { agentId: true } });
      if (!order) return jsonError(404, "Membership request not found", "NOT_FOUND");
      await lockPartnerWallet(tx, order.agentId);
      const current = await tx.partnerOrder.findUniqueOrThrow({ where: { id: request.id }, include: { agent: { select: { status: true, partnerMembership: true } } } });
      if (request.action === "CANCEL") {
        if (current.confirmedAt) return jsonError(409, "This payment is already confirmed", "ORDER_CONFIRMED");
        await tx.partnerOrder.updateMany({ where: { id: current.id, cancelledAt: null }, data: { cancelledAt: new Date() } });
        return NextResponse.json({ ok: true });
      }
      if (current.confirmedAt && current.paymentReference === request.paymentReference) return NextResponse.json({ ok: true });
      if (current.confirmedAt || current.cancelledAt || current.agent.status !== "APPROVED") {
        return jsonError(409, "This membership request cannot be confirmed", "ORDER_UNAVAILABLE");
      }
      const membership = current.agent.partnerMembership;
      const now = new Date();
      const quote = membershipQuote(tierByKey(current.tier)!, membership, now);
      if (!quote || quote.amount !== current.amountUsd) {
        return jsonError(409, "This price expired. Cancel the request so the agent can request a new quote.", "STALE_QUOTE");
      }

      const terms = {
        tier: current.tier,
        expiresAt: quote.expiresAt,
        paidCoupons: quote.paidCoupons + (quote.upgrade ? membership!.paidCoupons : 0),
        bonusCoupons: quote.upgrade ? membership!.bonusCoupons : quote.bonusCoupons,
        couponsUsed: quote.upgrade ? membership!.couponsUsed : 0,
      };
      await tx.partnerOrder.update({
        where: { id: current.id },
        data: { confirmedAt: now, confirmedBy: userId, paymentReference: request.paymentReference },
      });
      await tx.partnerMembership.upsert({
        where: { agentId: current.agentId },
        create: { agentId: current.agentId, ...terms },
        update: terms,
      });
      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return jsonError(409, "This payment reference has already been used", "DUPLICATE_PAYMENT");
    }
    throw error;
  }
}
