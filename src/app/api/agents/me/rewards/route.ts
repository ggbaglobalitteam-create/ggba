import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import {
  getSessionRole,
  getSessionUserId,
  jsonError,
  requireSession,
} from "@/lib/api/routeUtils";
import { isPartnerApplication, membershipQuote, PARTNER_TIERS, REWARDS, tierByKey } from "@/lib/gamification/tiers";
import { getXpBalance, lockPartnerWallet } from "@/lib/gamification/partnerWallet";
import { isFormSubmitted } from "@/lib/reminders/rules";

export const dynamic = "force-dynamic";

type LeaderboardRow = {
  rank: number;
  agentId: string;
  companyName: string;
  approved: number;
  isCurrent: boolean;
};

async function getAgent() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "AGENT") return jsonError(403, "Forbidden", "FORBIDDEN");

  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const agent = await prisma.agent.findUnique({
    where: { userId },
    select: { id: true, companyName: true, status: true },
  });
  if (!agent) return jsonError(404, "Agent profile not found", "AGENT_NOT_FOUND");

  return agent;
}

export async function GET() {
  const agent = await getAgent();
  if (agent instanceof Response) return agent;

  try {
    const applications = await prisma.application.findMany({
      where: { agentId: agent.id },
      select: { status: true, formData: true, destinationCountry: true, purpose: true },
    });

    const submittedApplications = applications.filter((app) => isFormSubmitted(app.formData));
    const submitted = submittedApplications.length;
    const approved = submittedApplications.filter((app) => app.status === "APPROVED").length;
    const partnerSubmitted = submittedApplications.filter((app) =>
      app.status !== "REJECTED" && isPartnerApplication(app.destinationCountry, app.purpose)
    ).length;

    const grouped = await prisma.application.groupBy({
      by: ["agentId"],
      where: { agentId: { not: null }, status: "APPROVED" },
      _count: { _all: true },
    });

    const sorted = grouped
      .filter((row): row is typeof row & { agentId: string } => Boolean(row.agentId))
      .sort((a, b) => b._count._all - a._count._all)
      .slice(0, 10);

    const agentIds = sorted.map((row) => row.agentId);
    const agents = agentIds.length
      ? await prisma.agent.findMany({
          where: { id: { in: agentIds } },
          select: { id: true, companyName: true, user: { select: { firstName: true, lastName: true } } },
        })
      : [];
    const nameById = new Map(
      agents.map((item) => [
        item.id,
        item.companyName?.trim() ||
          `${item.user.firstName ?? ""} ${item.user.lastName ?? ""}`.trim() ||
          "Partner agency",
      ])
    );

    const leaderboard: LeaderboardRow[] = sorted.map((row, index) => ({
      rank: index + 1,
      agentId: row.agentId,
      companyName: nameById.get(row.agentId) ?? "Partner agency",
      approved: row._count._all,
      isCurrent: row.agentId === agent.id,
    }));

    const [membership, xp, redemptions, order] = await Promise.all([
      prisma.partnerMembership.findUnique({ where: { agentId: agent.id } }),
      getXpBalance(prisma, agent.id),
      prisma.partnerReward.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: "desc" }, take: 20 }),
      prisma.partnerOrder.findFirst({
        where: { agentId: agent.id, confirmedAt: null, cancelledAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, tier: true, amountUsd: true },
      }),
    ]);
    const now = new Date();
    const active = Boolean(membership && membership.expiresAt > now);
    return NextResponse.json({
      agent: { id: agent.id, companyName: agent.companyName },
      eligible: agent.status === "APPROVED",
      tier: active && membership ? tierByKey(membership.tier) : null,
      membership,
      coupons: active && membership ? membership.paidCoupons + membership.bonusCoupons - membership.couponsUsed : 0,
      quotes: PARTNER_TIERS.flatMap((tier) => {
        const quote = membershipQuote(tier, membership, now);
        return quote ? [{ tier: tier.key, ...quote }] : [];
      }),
      order,
      xp,
      redemptions,
      stats: { submitted, approved, partnerSubmitted, conversionRate: submitted ? approved / submitted : 0 },
      leaderboard,
    });
  } catch (error) {
    console.error("[agents/me/rewards]", error);
    return jsonError(500, "Could not load rewards", "REWARDS_FAILED");
  }
}

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ORDER"), tier: z.enum(["ASSOCIATE", "BRONZE", "SILVER", "GOLD", "PLATINUM"]), amountUsd: z.number().int().positive() }),
  z.object({ action: z.literal("REDEEM"), kind: z.enum(["FAST_TRACK", "MOCK_INTERVIEW", "SPONSORED_ADS"]), requestId: z.uuid() }),
]);

export async function POST(req: Request) {
  const agent = await getAgent();
  if (agent instanceof Response) return agent;
  if (agent.status !== "APPROVED") return jsonError(403, "Only approved agents can use partner rewards", "AGENT_NOT_APPROVED");

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid rewards request", "VALIDATION_ERROR");
  const request = parsed.data;

  return prisma.$transaction(async (tx) => {
    await lockPartnerWallet(tx, agent.id);
    const currentAgent = await tx.agent.findUnique({ where: { id: agent.id }, select: { status: true } });
    if (currentAgent?.status !== "APPROVED") return jsonError(403, "Only approved agents can use partner rewards", "AGENT_NOT_APPROVED");
    if (request.action === "REDEEM") {
      const existing = await tx.partnerReward.findUnique({ where: { id: request.requestId } });
      if (existing) {
        return existing.agentId === agent.id && existing.kind === request.kind
          ? NextResponse.json({ id: existing.id })
          : jsonError(409, "This redemption reference has already been used", "CONFLICT");
      }
      const points = REWARDS[request.kind].xp;
      if (await getXpBalance(tx, agent.id) < points) return jsonError(409, "You need more XP to redeem this reward", "INSUFFICIENT_XP");
      const reward = await tx.partnerReward.create({
        data: { id: request.requestId, agentId: agent.id, kind: request.kind, points },
      });
      return NextResponse.json({ id: reward.id }, { status: 201 });
    }

    const pending = await tx.partnerOrder.findFirst({ where: { agentId: agent.id, confirmedAt: null, cancelledAt: null } });
    if (pending) {
      return pending.tier === request.tier && pending.amountUsd === request.amountUsd
        ? NextResponse.json({ id: pending.id })
        : jsonError(409, "You already have a membership request awaiting GGBA review", "PENDING_ORDER");
    }
    const membership = await tx.partnerMembership.findUnique({ where: { agentId: agent.id } });
    const quote = membershipQuote(tierByKey(request.tier)!, membership, new Date());
    if (!quote || quote.amount !== request.amountUsd) {
      return jsonError(409, "The membership price changed. Reload Rewards to see your current options.", "STALE_QUOTE");
    }
    const order = await tx.partnerOrder.create({ data: { agentId: agent.id, tier: request.tier, amountUsd: quote.amount } });
    return NextResponse.json({ id: order.id }, { status: 201 });
  });
}
