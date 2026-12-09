"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { REWARDS, tierByKey, type TierKey } from "@/lib/gamification/tiers";

type Agent = { companyName: string | null; user: { email: string } };
type Order = { id: string; tier: TierKey; amountUsd: number; agent: Agent };
type Reward = { id: string; kind: keyof typeof REWARDS; points: number; agent: Agent };
type Membership = { agentId: string; agent: Agent; tier: TierKey; expiresAt: string; paidCoupons: number; bonusCoupons: number; couponsUsed: number };
type Queue = { orders: Order[]; rewards: Reward[]; memberships: Membership[] };
type Action = { id: string; action: "CONFIRM"; paymentReference: string } |
  { id: string; action: "CANCEL" | "FULFILL" };

const expiryFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

async function loadQueue(signal?: AbortSignal): Promise<Queue> {
  const res = await fetch("/api/admin/partner-rewards", { signal });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Could not load partner requests.");
  return body;
}

export default function AdminPartnerRewardsPage() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadQueue(controller.signal).then(setQueue).catch((err) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, []);

  async function update(request: Action) {
    setBusy(request.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/partner-rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Could not update the request.");
      setQueue(await loadQueue());
      setNotice(request.action === "CONFIRM" ? "Payment confirmed and coupons issued." : request.action === "CANCEL" ? "Membership request cancelled." : "Reward marked fulfilled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the request.");
    } finally {
      setBusy("");
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const paymentReference = String(new FormData(event.currentTarget).get("reference") ?? "").trim();
    if (paymentReference) void update({ action: "CONFIRM", id, paymentReference });
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Partner rewards</h1>
        <p className="mt-1 text-sm text-gray-600">Confirm annual fees and upgrades after verifying payment, and mark XP rewards fulfilled after delivery.</p>
      </header>
      {(notice || error) && <p role={error ? "alert" : "status"} className={error ? "text-sm text-red-700" : "text-sm text-emerald-700"}>{error || notice}</p>}
      {!queue && !error && <p role="status" className="text-sm text-gray-600">Loading partner requests…</p>}
      {queue && (
        <>
          <Card>
            <h2 className="font-semibold text-[#0F1B2D]">Membership requests</h2>
            {!queue.orders.length && <p className="mt-2 text-sm text-gray-600">No requests awaiting payment confirmation.</p>}
            <ul className="divide-y divide-gray-100">
              {queue.orders.map((order) => (
                <li key={order.id} className="grid gap-3 py-4 lg:grid-cols-2">
                  <div>
                    <p className="font-medium">{tierByKey(order.tier)?.label} · USD {order.amountUsd}</p>
                    <p className="text-sm text-gray-600">{order.agent.companyName || order.agent.user.email}</p>
                    {order.agent.companyName && <p className="break-all text-sm text-gray-600">{order.agent.user.email}</p>}
                    <p className="break-all text-xs text-gray-500">{order.id}</p>
                  </div>
                  <form onSubmit={(event) => confirm(event, order.id)} className="space-y-2">
                    <label className="block text-sm font-medium" htmlFor={`reference-${order.id}`}>Verified payment reference</label>
                    <input id={`reference-${order.id}`} name="reference" required maxLength={150} className="form-control" />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" type="submit" disabled={Boolean(busy)}>Confirm payment</Button>
                      <Button size="sm" type="button" variant="outline" disabled={Boolean(busy)}
                        onClick={() => void update({ id: order.id, action: "CANCEL" })}>Cancel request</Button>
                    </div>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="font-semibold text-[#0F1B2D]">XP reward fulfillment</h2>
            {!queue.rewards.length && <p className="mt-2 text-sm text-gray-600">No rewards awaiting fulfillment.</p>}
            <ul className="divide-y divide-gray-100">
              {queue.rewards.map((reward) => (
                <li key={reward.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-medium">{REWARDS[reward.kind].label} · {reward.points} XP</p>
                    <p className="break-all text-sm text-gray-600">{reward.agent.companyName ? `${reward.agent.companyName} · ` : ""}{reward.agent.user.email}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={Boolean(busy)}
                    onClick={() => void update({ id: reward.id, action: "FULFILL" })}>Mark fulfilled</Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="font-semibold text-[#0F1B2D]">Active memberships</h2>
            {!queue.memberships.length && <p className="mt-2 text-sm text-gray-600">No active memberships.</p>}
            <ul className="divide-y divide-gray-100">
              {queue.memberships.map((membership) => (
                <li key={membership.agentId} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">{membership.agent.companyName || membership.agent.user.email}</p>
                    {membership.agent.companyName && <p className="break-all text-gray-600">{membership.agent.user.email}</p>}
                  </div>
                  <div>
                    <p className="font-medium">{tierByKey(membership.tier)?.label}</p>
                    <p className="text-gray-600">
                      {membership.paidCoupons + membership.bonusCoupons - membership.couponsUsed} coupons left · Expires {expiryFormat.format(new Date(membership.expiresAt))} (UTC)
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
