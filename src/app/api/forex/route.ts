import { NextResponse } from "next/server";

import {
  FALLBACK_FOREX,
  FOREX_CURRENCIES,
  type ForexSnapshot,
} from "@/lib/forex/fallbackRates";

export const revalidate = 900;

type ProviderPayload = {
  base?: string;
  date?: string;
  rates?: Record<string, number>;
};

function pickRates(rates: Record<string, number> | undefined) {
  const picked: Record<string, number> = {};
  for (const currency of FOREX_CURRENCIES) {
    const value = Number(rates?.[currency]);
    if (Number.isFinite(value) && value > 0) picked[currency] = value;
  }
  return picked;
}

async function fetchFromProvider(): Promise<ForexSnapshot | null> {
  const url = process.env.FOREX_API_URL?.trim();
  if (!url) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      next: { revalidate: 900 },
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as ProviderPayload;
    const rates = pickRates(payload.rates);
    if (!Object.keys(rates).length) return null;

    return {
      base: payload.base || "EUR",
      rates,
      asOf: payload.date || new Date().toISOString().slice(0, 10),
      stale: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  const live = await fetchFromProvider();
  const snapshot: ForexSnapshot =
    live ?? {
      base: FALLBACK_FOREX.base,
      rates: { ...FALLBACK_FOREX.rates },
      asOf: FALLBACK_FOREX.asOf,
      stale: true,
    };

  return NextResponse.json(snapshot, {
    headers: {
      // Serve cached rates from the edge and keep them out of the browser cache
      // for too long, so a provider recovery is picked up within 15 minutes.
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=300",
    },
  });
}
