import { FOREX_CURRENCIES, FOREX_REFRESH_MS, FOREX_RETRY_MS, isForexDate, type ForexSnapshot } from "./rates";

const URL = `https://api.frankfurter.dev/v2/rates?base=EUR&quotes=${FOREX_CURRENCIES.join(",")}`;

function retryDelay(header: string | null) {
  if (!header) return FOREX_RETRY_MS;
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(delay, FOREX_RETRY_MS) : FOREX_RETRY_MS;
}

export function createForexCache(request: typeof fetch = fetch) {
  let last: ForexSnapshot = { base: "EUR", rates: {}, dates: {}, asOf: null, stale: true };
  let nextCheck = 0;
  let pending: Promise<void> | undefined;

  async function refresh() {
    let delay = FOREX_RETRY_MS;
    try {
      const response = await request(URL, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
        headers: { accept: "application/json" },
      });
      if (!response.ok) {
        delay = retryDelay(response.headers.get("retry-after"));
        throw new Error("Reference rates unavailable");
      }
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) throw new Error("Invalid reference rates");

      const rates = { ...last.rates };
      const dates = { ...last.dates };
      let complete = true;
      for (const currency of FOREX_CURRENCIES) {
        const row = rows.find((item) => item?.base === "EUR" && item.quote === currency);
        if (!row || typeof row.rate !== "number" || !Number.isFinite(row.rate) || row.rate <= 0 ||
          !isForexDate(row.date) || row.date < (dates[currency] ?? "")) {
          complete = false;
          continue;
        }
        rates[currency] = row.rate;
        dates[currency] = row.date;
      }
      last = { base: "EUR", rates, dates, asOf: Object.values(dates).sort().at(-1) ?? null, stale: !complete };
      if (complete) delay = FOREX_REFRESH_MS;
    } catch {
      last = { ...last, stale: true };
    } finally {
      nextCheck = Date.now() + delay;
    }
  }

  return async function getForex() {
    if (Date.now() >= nextCheck) {
      pending ??= refresh().finally(() => { pending = undefined; });
      await pending;
    }
    return { snapshot: last, cacheSeconds: Math.max(1, Math.floor((nextCheck - Date.now()) / 1000)) };
  };
}
