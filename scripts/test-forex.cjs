const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(compiled.outputText, filename);
};

const { createForexCache } = require("../src/lib/forex/provider.ts");
const { FOREX_CURRENCIES, FOREX_REFRESH_MS, FOREX_RETRY_MS } = require("../src/lib/forex/rates.ts");

async function main() {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const rows = FOREX_CURRENCIES.map((quote, index) => ({
      base: "EUR", quote, date: `2026-12-${10 + index}`, rate: index + 1.25,
    }));
    let response = Response.json(rows);
    let calls = 0;
    const getForex = createForexCache(async (url, options) => {
      assert.equal(new URL(url).searchParams.get("quotes"), FOREX_CURRENCIES.join(","));
      assert.ok(options.signal instanceof AbortSignal);
      calls++;
      return response;
    });

    const results = await Promise.all([getForex(), getForex(), getForex()]);
    assert.equal(calls, 1);
    assert.equal(results[0].cacheSeconds, FOREX_REFRESH_MS / 1000);
    assert.equal(results[0].snapshot.stale, false);
    assert.equal(results[0].snapshot.asOf, "2026-12-13");
    assert.equal(results[0].snapshot.dates.USD, "2026-12-10");
    assert.deepEqual(results[0].snapshot, results[2].snapshot);

    response = new Response(null, { status: 429, headers: { "Retry-After": "900" } });
    now += FOREX_REFRESH_MS;
    const limited = await getForex();
    assert.equal(limited.cacheSeconds, 900);
    assert.equal(limited.snapshot.stale, true);
    assert.deepEqual(limited.snapshot.rates, results[0].snapshot.rates);
    await getForex();
    assert.equal(calls, 2);

    now += 900_000;
    response = Response.json([
      { ...rows[0], rate: 1.5, date: "2026-12-14" },
      { ...rows[1], rate: 0 },
      { ...rows[2], date: "2026-02-31" },
      { ...rows[3], date: "2026-12-01" },
    ]);
    const partial = await getForex();
    assert.equal(partial.cacheSeconds, FOREX_RETRY_MS / 1000);
    assert.equal(partial.snapshot.rates.USD, 1.5);
    assert.equal(partial.snapshot.rates.GEL, rows[1].rate);
    assert.equal(partial.snapshot.dates.INR, rows[2].date);
    assert.equal(partial.snapshot.dates.BYN, rows[3].date);
    assert.equal(partial.snapshot.stale, true);

    now += FOREX_RETRY_MS;
    response = Response.json(rows.map((row) => ({ ...row, date: "2026-12-14" })));
    assert.equal((await getForex()).snapshot.stale, false);

    const unavailable = createForexCache(async () => { throw new Error("offline"); });
    const { snapshot } = await unavailable();
    assert.deepEqual(snapshot, { base: "EUR", dates: {}, rates: {}, asOf: null, stale: true });
  } finally {
    Date.now = realNow;
  }
}

main().then(() => console.log("Forex cache, timestamps, backoff, fallback and recovery passed"))
  .catch((error) => { console.error(error); process.exitCode = 1; });
