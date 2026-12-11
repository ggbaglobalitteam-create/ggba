export const FOREX_CURRENCIES = ["USD", "GEL", "INR", "BYN"] as const;
export const FOREX_REFRESH_MS = 60 * 60_000;
export const FOREX_RETRY_MS = 5 * 60_000;

type ForexCurrency = (typeof FOREX_CURRENCIES)[number];

export type ForexSnapshot = {
  base: "EUR";
  rates: Partial<Record<ForexCurrency, number>>;
  dates: Partial<Record<ForexCurrency, string>>;
  asOf: string | null;
  stale: boolean;
};

export function isForexDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}
