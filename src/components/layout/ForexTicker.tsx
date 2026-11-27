"use client";

import { useEffect, useState } from "react";

import { FOREX_CURRENCIES, type ForexSnapshot } from "@/lib/forex/fallbackRates";

function formatRate(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: value >= 20 ? 1 : 3,
    maximumFractionDigits: value >= 20 ? 1 : 3,
  });
}

export default function ForexTicker() {
  const [snapshot, setSnapshot] = useState<ForexSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/forex")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("rates unavailable"))))
      .then((data: ForexSnapshot) => {
        if (active) setSnapshot(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, []);

  if (failed) return null;
  // Reserve the row while loading so the header does not jump.
  if (!snapshot) return <div className="h-full min-w-[220px]" aria-hidden />;

  const currencies = FOREX_CURRENCIES.filter((currency) => typeof snapshot.rates[currency] === "number");
  if (!currencies.length) return null;

  return (
    <div
      className="flex items-center gap-4 whitespace-nowrap text-[11px] text-gray-300"
      title="Indicative interbank rates. Not for transactions."
    >
      <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C6A96A] md:inline">
        FX · {snapshot.base}
      </span>
      <div className="flex items-center gap-3 overflow-x-auto">
        {currencies.map((currency) => (
          <span key={currency} className="flex items-baseline gap-1">
            <span className="font-semibold text-gray-400">{currency}</span>
            <span className="tabular-nums text-gray-100">{formatRate(snapshot.rates[currency])}</span>
          </span>
        ))}
      </div>
      <span className="hidden text-[10px] text-gray-500 lg:inline">
        {snapshot.stale ? "last known · " : ""}indicative, not for transactions
      </span>
    </div>
  );
}
