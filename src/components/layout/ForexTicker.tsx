"use client";

import { useEffect, useState } from "react";
import { Info } from "lucide-react";

import { FOREX_CURRENCIES, FOREX_REFRESH_MS, FOREX_RETRY_MS, isForexDate, type ForexSnapshot } from "@/lib/forex/rates";

const storageKey = "ggba-eur-reference-rates-v1";
const rateFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
let snapshot: ForexSnapshot | undefined;
let pending: Promise<ForexSnapshot | undefined> | undefined;
let nextCheck = 0;

function retainRates(received: ForexSnapshot) {
  const rates = { ...snapshot?.rates };
  const dates = { ...snapshot?.dates };
  let stale = received.stale;
  for (const currency of FOREX_CURRENCIES) {
    const rate = received.rates?.[currency];
    const date = received.dates?.[currency];
    if (typeof rate === "number" && Number.isFinite(rate) && rate > 0 &&
      isForexDate(date) && date >= (dates[currency] ?? "")) {
      rates[currency] = rate;
      dates[currency] = date;
    } else {
      stale = true;
    }
  }
  const asOf = Object.values(dates).sort().at(-1) ?? null;
  if (!asOf) return;
  snapshot = { base: "EUR", rates, dates, asOf, stale };
}

function refreshRates() {
  if (Date.now() < nextCheck) return Promise.resolve(snapshot);
  pending ??= fetch("/api/forex", { signal: AbortSignal.timeout(6000) })
    .then(async (response) => {
      if (!response.ok) throw new Error("Reference rates unavailable");
      const data: ForexSnapshot = await response.json();
      if (data.base !== "EUR") throw new Error("Invalid reference rates");
      retainRates(data);
      if (snapshot) {
        try { localStorage.setItem(storageKey, JSON.stringify(snapshot)); } catch {}
      }
    })
    .catch(() => {
      if (snapshot) snapshot = { ...snapshot, stale: true };
    })
    .finally(() => {
      nextCheck = Date.now() + (snapshot && !snapshot.stale ? FOREX_REFRESH_MS : FOREX_RETRY_MS);
      pending = undefined;
    })
    .then(() => snapshot);
  return pending;
}

export default function ForexTicker() {
  const [current, setCurrent] = useState<ForexSnapshot>();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: number;
    if (!snapshot) {
      try {
        const saved: ForexSnapshot = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (saved?.base === "EUR") retainRates({ ...saved, stale: true });
      } catch {}
    }
    setCurrent(snapshot);

    async function check() {
      const result = await refreshRates();
      if (!active) return;
      setCurrent(result);
      setChecked(true);
      timer = window.setTimeout(check, Math.max(1000, nextCheck - Date.now()));
    }
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div role="group" aria-label="EUR exchange rates"
      className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 text-xs text-slate-200 sm:gap-x-4 sm:text-sm">
      <span className="font-semibold text-ggba-gold">1 EUR</span>
      {FOREX_CURRENCIES.map((currency) => {
        const rate = current?.rates[currency];
        return (
          <span key={currency} className="inline-flex items-baseline gap-1">
            {currency}
            <span className="min-w-[5ch] text-right font-semibold tabular-nums text-white">
              {rate === undefined ? <span aria-label="Unavailable">—</span> : rateFormat.format(rate)}
            </span>
          </span>
        );
      })}
      <details className="relative">
        <summary aria-label={current?.stale ? "Exchange rate information, stale rates" : "Exchange rate information"}
          className="flex min-h-6 cursor-pointer list-none items-center justify-center gap-1 rounded px-1 text-ggba-gold hover:text-white [&::-webkit-details-marker]:hidden">
          {current?.stale && <span className="font-semibold">Stale</span>}
          <Info aria-hidden="true" className="size-4" />
        </summary>
        <div className="absolute right-0 top-full z-10 mt-1 w-[min(19rem,calc(100vw-1.5rem))] space-y-2 rounded-lg border border-ggba-gold/40 bg-ggba-navy p-3 text-left text-xs leading-relaxed text-white shadow-lg">
          <p>Reference rates from <a href="https://frankfurter.dev/" className="text-ggba-gold underline">Frankfurter</a>. Indicative only. Do not use for transactions.</p>
          {current ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3">
              {FOREX_CURRENCIES.map((currency) => (
                <div className="contents" key={currency}>
                  <dt>{currency}</dt>
                  <dd>{current.dates[currency] ? <time dateTime={current.dates[currency]}>{current.dates[currency]}</time> : "Unavailable"}</dd>
                </div>
              ))}
            </dl>
          ) : <p>{checked ? "Rates are currently unavailable." : "Loading reference rates…"}</p>}
          {current?.stale && <p>Some rates could not be refreshed. Available values show their original publication dates.</p>}
        </div>
      </details>
    </div>
  );
}
