"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Crown, Loader2, Target, TrendingUp, Trophy } from "lucide-react";

import { Card } from "@/components/portal/Card";
import { Table, TableCell, TableRow } from "@/components/portal/Table";
import { TierBadge } from "@/components/portal/TierBadge";
import type { TierDefinition, TierKey, TierStats } from "@/lib/gamification/tiers";

type RewardsResponse = {
  tier: TierDefinition & { key: TierKey };
  next: (TierDefinition & { key: TierKey }) | null;
  progress: number;
  missing: { approved: number; conversionPoints: number };
  stats: TierStats;
  leaderboard: Array<{
    rank: number;
    companyName: string;
    approved: number;
    isCurrent: boolean;
  }>;
  error?: string;
};

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export default function AgentRewardsPage() {
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    fetch("/api/agents/me/rewards")
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Could not load rewards");
        return json as RewardsResponse;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load rewards");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-gray-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your rewards…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">
        {error || "Rewards are unavailable right now."}
      </div>
    );
  }

  const { tier, next, stats, progress, missing, leaderboard } = data;
  const progressPct = Math.round(progress * 100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Partner rewards</h1>
        <p className="mt-1 text-sm text-gray-500">
          Your tier is based on submitted applications and your approval rate. Rejected or
          withdrawn cases never count towards progress.
        </p>
      </div>

      <Card className="bg-gradient-to-br from-[#0F1B2D] to-[#16304f] text-white">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C6A96A]">
              Current tier
            </p>
            <div className="mt-2 flex items-center gap-3">
              <TierBadge tier={tier.key} className="bg-white/10 text-white border-white/20" />
              <span className="text-sm text-gray-300">{tier.perks.length} partner perks active</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-6 text-center">
            <div>
              <p className="text-2xl font-bold">{stats.submitted}</p>
              <p className="text-[11px] uppercase tracking-wide text-gray-400">Submitted</p>
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.approved}</p>
              <p className="text-[11px] uppercase tracking-wide text-gray-400">Approved</p>
            </div>
            <div>
              <p className="text-2xl font-bold">{percent(stats.conversionRate)}</p>
              <p className="text-[11px] uppercase tracking-wide text-gray-400">Approval rate</p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#0F1B2D]">
                {next ? `Progress to ${next.label}` : "Top tier unlocked"}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {next
                  ? `${missing.approved} more approved application(s)${
                      missing.conversionPoints > 0
                        ? ` and ${missing.conversionPoints} percentage point(s) of approval rate`
                        : ""
                    } to reach ${next.label}.`
                  : "You are receiving every partner benefit GGBA Global offers."}
              </p>
            </div>
            {next ? <Trophy className="h-6 w-6 text-[#C6A96A]" /> : <Crown className="h-6 w-6 text-[#C6A96A]" />}
          </div>

          <div className="mt-6">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-[#C6A96A] transition-all"
                style={{ width: `${next ? progressPct : 100}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-gray-500">{next ? `${progressPct}% of the way there` : "100% complete"}</p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-100 bg-[#F6F8FB] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <Target className="h-4 w-4" /> Approved cases
              </div>
              <p className="mt-2 text-sm text-gray-700">
                {stats.approved} approved
                {next ? ` · target ${next.minApproved}` : ""}
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#F6F8FB] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <TrendingUp className="h-4 w-4" /> Approval rate
              </div>
              <p className="mt-2 text-sm text-gray-700">
                {percent(stats.conversionRate)}
                {next ? ` · target ${percent(next.minConversion)}` : ""}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-[#0F1B2D]">Your perks</h2>
          <ul className="mt-4 space-y-3">
            {tier.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2 text-sm text-gray-600">
                <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
          {next ? (
            <div className="mt-6 rounded-lg border border-dashed border-gray-200 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Unlocks at {next.label}
              </p>
              <ul className="mt-2 space-y-1 text-sm text-gray-600">
                {next.perks
                  .filter((perk) => !tier.perks.includes(perk))
                  .map((perk) => (
                    <li key={perk}>• {perk}</li>
                  ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>

      <Card noPadding>
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[#0F1B2D]">
            <Award className="h-5 w-5 text-[#C6A96A]" /> Top partners this month
          </h2>
          <span className="text-xs text-gray-400">by approved applications</span>
        </div>
        {leaderboard.length ? (
          <Table columns={[{ label: "Rank", width: "10%" }, { label: "Partner agency", width: "60%" }, { label: "Approved", width: "30%", align: "right" }]}>
            {leaderboard.map((row) => (
              <TableRow key={`${row.rank}-${row.companyName}`} className={row.isCurrent ? "bg-[#FBF7EE]" : ""}>
                <TableCell className="font-semibold text-gray-500">#{row.rank}</TableCell>
                <TableCell>
                  <span className="font-medium text-[#0F1B2D]">{row.companyName}</span>
                  {row.isCurrent ? <span className="ml-2 text-xs font-semibold text-[#C6A96A]">You</span> : null}
                </TableCell>
                <TableCell className="text-right font-semibold text-gray-700">
                  {row.approved}
                </TableCell>
              </TableRow>
            ))}
          </Table>
        ) : (
          <p className="px-6 py-8 text-sm text-gray-500">
            No approved applications yet — the leaderboard fills up as partner cases are approved.
          </p>
        )}
      </Card>
    </div>
  );
}
