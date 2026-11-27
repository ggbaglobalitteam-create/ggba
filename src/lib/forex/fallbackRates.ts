/**
 * Last-known indicative FX snapshot. Used when the provider is unreachable so
 * the header never blocks a page render. Update these values whenever the
 * provider contract changes or a new base currency is used.
 */
export const FALLBACK_FOREX = {
  base: "EUR",
  asOf: "2026-11-01",
  rates: {
    USD: 1.09,
    GEL: 2.95,
    INR: 90.4,
    BYN: 3.57,
  },
} as const;

export const FOREX_CURRENCIES = ["USD", "GEL", "INR", "BYN"] as const;
export type ForexCurrency = (typeof FOREX_CURRENCIES)[number];

export type ForexSnapshot = {
  base: string;
  rates: Record<string, number>;
  asOf: string;
  stale: boolean;
};
