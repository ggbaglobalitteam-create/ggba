"use client";

import { useEffect, useState } from "react";
import { Award, Loader2 } from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableCell, TableRow } from "@/components/portal/Table";
import { TierBadge } from "@/components/portal/TierBadge";
import { CLEAN_FILE_XP, COUPON_USD, PARTNER_TIERS, REWARDS, tierByKey, type TierKey } from "@/lib/gamification/tiers";

type RewardKind = keyof typeof REWARDS;
type Request = { action: "ORDER"; tier: TierKey; amountUsd: number } | { action: "REDEEM"; kind: RewardKind; requestId: string };

type RewardsResponse = {
  eligible: boolean;
  tier: { key: TierKey } | null;
  membership: { expiresAt: string; couponsUsed: number; paidCoupons: number; bonusCoupons: number } | null;
  coupons: number;
  quotes: Array<{ tier: TierKey; amount: number; paidCoupons: number; bonusCoupons: number; upgrade: boolean }>;
  order: { id: string; tier: TierKey; amountUsd: number } | null;
  xp: number;
  redemptions: Array<{ id: string; kind: RewardKind; points: number; fulfilledAt: string | null }>;
  stats: { submitted: number; approved: number; conversionRate: number; partnerSubmitted: number };
  leaderboard: Array<{ rank: number; companyName: string; approved: number; isCurrent: boolean }>;
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

async function loadRewards(signal?: AbortSignal): Promise<RewardsResponse> {
  const res = await fetch("/api/agents/me/rewards", { signal });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Could not load rewards.");
  return data;
}

export default function AgentRewardsPage() {
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [redemptionIds, setRedemptionIds] = useState<Partial<Record<RewardKind, string>>>({});

  useEffect(() => {
    const controller = new AbortController();
    loadRewards(controller.signal).then(setData).catch((err) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, []);

  async function submit(request: Request) {
    const key = request.action === "ORDER" ? request.tier : request.kind;
    setBusy(key);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/agents/me/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Could not submit your request.");
      setData(await loadRewards());
      setNotice(request.action === "ORDER" ? "Membership request sent to GGBA." : "Reward requested. GGBA will arrange fulfillment.");
      if (request.action === "REDEEM") setRedemptionIds((ids) => ({ ...ids, [request.kind]: undefined }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your rewards.");
    } finally {
      setBusy("");
    }
  }

  if (!data) return (
    <div className="flex min-h-[50vh] items-center justify-center text-gray-600" role={error ? "alert" : "status"}>
      {error || <><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading your rewards…</>}
    </div>
  );

  const { tier, membership, coupons, xp, stats, leaderboard, order } = data;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">GGBA Global Partner Program</h1>
        <p className="mt-1 text-sm text-gray-600">Student recruitment and international workforce placement in Belarus and Georgia</p>
      </header>

      {(notice || error) && <p role={error ? "alert" : "status"} className={error ? "text-sm text-red-700" : "text-sm text-emerald-700"}>{error || notice}</p>}

      <Card className="bg-gradient-to-br from-[#0F1B2D] to-[#16304f] text-white">
        <div className="grid gap-6 sm:grid-cols-3">
          <div>
            <p className="mb-2 text-sm text-gray-300">Membership</p>
            {tier ? <TierBadge tier={tier.key} /> : <p className="font-semibold">{membership ? "Expired" : "No active membership"}</p>}
            {membership && <p className="mt-2 text-xs text-gray-300">{tier ? "Active through" : "Expired on"} {dateFormat.format(new Date(membership.expiresAt))} (UTC)</p>}
          </div>
          <div>
            <p className="text-sm text-gray-300">Coupon wallet</p>
            <p className="mt-1 text-2xl font-bold">{coupons} <span className="text-base font-normal">coupons · {"$"}{coupons * COUPON_USD} in credit</span></p>
            {tier && membership && <p className="mt-1 text-xs text-gray-300">{membership.couponsUsed} of {membership.paidCoupons + membership.bonusCoupons} used this year</p>}
          </div>
          <div>
            <p className="text-sm text-gray-300">Available XP</p>
            <p className="mt-1 text-2xl font-bold">{xp} XP</p>
            <p className="mt-1 text-xs text-gray-300">{CLEAN_FILE_XP} XP per eligible submitted application with all required documents uploaded</p>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold text-[#0F1B2D]">Redeem XP</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(Object.entries(REWARDS) as Array<[RewardKind, (typeof REWARDS)[RewardKind]]>).map(([kind, reward]) => (
            <div key={kind} className="flex flex-col items-start justify-between gap-3 rounded-lg border border-gray-200 p-4">
              <div>
                <p className="font-medium text-[#0F1B2D]">{reward.label}</p>
                <p className="text-sm text-gray-600">{reward.xp} XP</p>
              </div>
              <Button size="sm" variant="outline" disabled={!data.eligible || xp < reward.xp || Boolean(busy)} isLoading={busy === kind}
                onClick={() => {
                  const requestId = redemptionIds[kind] ?? crypto.randomUUID();
                  setRedemptionIds((ids) => ({ ...ids, [kind]: requestId }));
                  void submit({ action: "REDEEM", kind, requestId });
                }}>
                Redeem {reward.label}
              </Button>
            </div>
          ))}
        </div>
        {data.redemptions.length > 0 && (
          <details className="mt-4 text-sm text-gray-700">
            <summary className="cursor-pointer font-medium">Recent redemptions</summary>
            <ul className="mt-2 divide-y divide-gray-100">
              {data.redemptions.map((reward) => (
                <li key={reward.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{REWARDS[reward.kind].label} · {reward.points} XP</span>
                  <span>{reward.fulfilledAt ? "Fulfilled" : "Pending fulfillment"}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold text-[#0F1B2D]">Annual membership plans</h2>
        <p className="mt-1 text-sm text-gray-600">
          Your full annual fee becomes application credit. When you submit an eligible case with a payment step, one $10 coupon is reserved and applied to its payment.
          Upgrade during your membership and pay the difference. Use all paid coupons before expiry to earn five extra coupons on paid renewal.
        </p>
        {!data.eligible && <p className="mt-3 text-sm text-gray-700">An approved agent account is required to request a plan or redeem XP.</p>}
        {order && (
          <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {tierByKey(order.tier)?.label} requested for {"$"}{order.amountUsd}. Contact GGBA to arrange payment using reference {order.id}.
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PARTNER_TIERS.map((plan) => {
            const quote = data.quotes.find((item) => item.tier === plan.key);
            return (
              <div key={plan.key} className={`flex flex-col rounded-lg border p-4 ${tier?.key === plan.key ? "border-[#C6A96A] bg-[#FBF7EE]" : "border-gray-200"}`}>
                <h3 className="font-semibold text-[#0F1B2D]">{plan.label}</h3>
                <p className="mt-1 text-sm text-gray-700">{"$"}{plan.fee} per year · {plan.fee / COUPON_USD} coupons</p>
                <ul className="my-3 grow list-disc space-y-1 pl-5 text-sm text-gray-600">
                  {plan.perks.map((perk) => <li key={perk}>{perk}</li>)}
                </ul>
                {tier?.key === "PLATINUM" && plan.key === tier.key && (
                  <p className="mb-3 text-sm font-medium text-gray-700">Trip progress · {Math.min(60, stats.partnerSubmitted)} of 60 eligible applications</p>
                )}
                {tier?.key === plan.key && <p className="text-sm font-medium text-[#705421]">Current plan</p>}
                {quote && (
                  <Button variant="outline" className="self-start" disabled={!data.eligible || Boolean(order || busy)} isLoading={busy === plan.key}
                    onClick={() => void submit({ action: "ORDER", tier: plan.key, amountUsd: quote.amount })}>
                    {quote.upgrade ? "Request upgrade" : membership ? "Request renewal" : "Request membership"} · {"$"}{quote.amount}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card noPadding>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-6 py-4">
          <h2 className="flex items-center gap-2 font-semibold text-[#0F1B2D]"><Award className="h-5 w-5 text-[#C6A96A]" />Top partners by approvals</h2>
          <p className="text-sm text-gray-600">{stats.submitted} submitted · {stats.approved} approved · {Math.round(stats.conversionRate * 100)}% approval rate</p>
        </div>
        {leaderboard.length ? (
          <Table columns={[{ label: "Rank" }, { label: "Partner agency" }, { label: "Approved", align: "right" }]}>
            {leaderboard.map((row) => (
              <TableRow key={row.rank} className={row.isCurrent ? "bg-[#FBF7EE]" : ""}>
                <TableCell>#{row.rank}</TableCell>
                <TableCell>{row.companyName}{row.isCurrent && <span className="ml-2 text-xs font-semibold text-[#705421]">You</span>}</TableCell>
                <TableCell className="text-right">{row.approved}</TableCell>
              </TableRow>
            ))}
          </Table>
        ) : <p className="px-6 py-8 text-sm text-gray-600">No approved applications yet.</p>}
      </Card>
    </div>
  );
}
