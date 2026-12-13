// Search a pool's recent 15m candles for a stop level that a single trade gapped through.
// Usage: node --env-file=.env scripts/find-gap.mjs <pool> [days=6]
import { getPool, getCandles, getTrades, stats } from "../lib/coingecko.mjs";
import { replay } from "../lib/replay.mjs";
const [pool, daysArg] = process.argv.slice(2);
const days = Number(daysArg ?? 6);
const info = await getPool(pool);
const now = Math.floor(Date.now() / 1000 / 900) * 900 - 3600;
const candles = await getCandles(pool, info.baseMint, now - days * 86400, now, 900);
const drops = candles.map((c, i) => ({ i, c, d: c.l / c.o - 1 })).sort((a, b) => a.d - b.d).slice(0, 6);
console.log(info.name, info.reserveUsd, "candles", candles.length, "worst drops", drops.map((x) => x.d.toFixed(3)).join(" "));
for (const { i, c } of drops) {
  const t = await getTrades(pool, info.baseMint, c.t, c.t + 900);
  if (!t.complete) continue;
  const tr = t.trades;
  let runMin = Infinity;
  let best = null;
  for (const x of tr) {
    if (x.price <= 0) continue;
    if (runMin < Infinity && x.side === "sell" && x.usd >= 10 && x.price < runMin * 0.968) {
      const stop = runMin * 0.999;
      const gap = (stop - x.price) / stop;
      if (!best || gap > best.gap) best = { stop, gap, x };
    }
    runMin = Math.min(runMin, x.price);
  }
  if (!best) continue;
  for (const back of [12, 18, 24]) {
    const k = i - back;
    if (k < 0) continue;
    const win = candles.filter((z) => z.t >= candles[k].t && z.t < candles[k].t + 12 * 3600);
    const r = replay({ candles: win, interval: 900, trades: tr, tradesComplete: true, stop: best.stop, from: candles[k].t, to: candles[k].t + 12 * 3600 });
    console.log(JSON.stringify({ start: candles[k].t, hours: 12, stop: Number(best.stop.toPrecision(6)), gapPct: +(best.gap * 100).toFixed(1), verdict: r.verdict, reason: r.reason, printGap: r.print?.gapBps, trig: r.trigger?.candleStart === c.t }));
  }
}
console.log("credits", stats.requests);
