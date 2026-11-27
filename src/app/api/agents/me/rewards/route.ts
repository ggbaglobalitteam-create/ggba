import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  getSessionRole,
  getSessionUserId,
  jsonError,
  requireSession,
} from "@/lib/api/routeUtils";
import { computeTier, type TierStats } from "@/lib/gamification/tiers";
import { isFormSubmitted } from "@/lib/reminders/rules";

export const dynamic = "force-dynamic";

type LeaderboardRow = {
  rank: number;
  agentId: string;
  companyName: string;
  approved: number;
  isCurrent: boolean;
};

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "AGENT") return jsonError(403, "Forbidden", "FORBIDDEN");

  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const agent = await prisma.agent.findUnique({
    where: { userId },
    select: { id: true, companyName: true },
  });
  if (!agent) return jsonError(404, "Agent profile not found", "AGENT_NOT_FOUND");

  let stats: TierStats = { submitted: 0, approved: 0, conversionRate: 0 };
  let leaderboard: LeaderboardRow[] = [];

  try {
    const applications = await prisma.application.findMany({
      where: { agentId: agent.id },
      select: { status: true, formData: true },
    });

    const submitted = applications.filter((app) => isFormSubmitted(app.formData)).length;
    const approved = applications.filter(
      (app) => isFormSubmitted(app.formData) && app.status === "APPROVED"
    ).length;

    const tierResult = computeTier({ submitted, approved });
    stats = tierResult.stats;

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

    leaderboard = sorted.map((row, index) => ({
      rank: index + 1,
      agentId: row.agentId,
      companyName: nameById.get(row.agentId) ?? "Partner agency",
      approved: row._count._all,
      isCurrent: row.agentId === agent.id,
    }));

    const result = computeTier({ submitted, approved });
    return NextResponse.json({
      agent: { id: agent.id, companyName: agent.companyName },
      tier: result.tier,
      next: result.next,
      progress: result.progress,
      missing: result.missing,
      stats,
      leaderboard,
    });
  } catch (error) {
    console.error("[agents/me/rewards]", error);
    return jsonError(500, "Could not load rewards", "REWARDS_FAILED");
  }
}
