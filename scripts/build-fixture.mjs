// Build a committed replay fixture from live CoinGecko data.
// Usage: node --env-file=.env scripts/build-fixture.mjs <id> <pool> <startUnix> <hours> [dropPct=3]
// Stores the window's candles plus trades for every candle whose low is at least
// dropPct below the window's first open (where stops get tested).
import { writeFileSync } from "node:fs";
import { getPool, getCandles, getTrades, stats } from "../lib/coingecko.mjs";
import { verifyTx } from "../lib/solana.mjs";
import { INTERVAL } from "../lib/rehearse.mjs";

const [id, poolAddr, startArg, hoursArg, dropArg] = process.argv.slice(2);
if (!id || !poolAddr || !startArg) throw new Error("usage: build-fixture.mjs <id> <pool> <start> <hours> [dropPct]");
const start = Number(startArg);
const hours = Number(hoursArg ?? 24);
const drop = Number(dropArg ?? 3) / 100;
const pool = await getPool(poolAddr);
const mint = pool.baseMint;
const to = start + hours * 3600;
const candles = await getCandles(pool.address, mint, start, to, INTERVAL);
const threshold = candles[0].o * (1 - drop);
const trades = [];
const tradeSpans = [];
for (const c of candles) {
  if (c.l > threshold) continue;
  const r = await getTrades(pool.address, mint, c.t, c.t + INTERVAL);
  if (!r.complete) continue; // never store a capped sample as if complete
  trades.push(...r.trades);
  tradeSpans.push([c.t, c.t + INTERVAL]);
}
const sampleSell = trades.find((t) => t.side === "sell");
const proof = sampleSell ? { tx: sampleSell.tx, ...(await verifyTx(sampleSell.tx, pool.address)) } : null;
const fx = {
  id,
  capturedAt: new Date().toISOString(),
  source: "CoinGecko onchain API (pools/{pool}/ohlcv/minute, pools/{pool}/trades/range)",
  pool,
  mint,
  start,
  hours,
  interval: INTERVAL,
  candles,
  tradeSpans,
  trades,
  proofSample: proof,
  credits: stats.requests,
};
writeFileSync(new URL(`../data/fixtures/${id}.json`, import.meta.url), JSON.stringify(fx, null, 1));
console.log(id, "candles", candles.length, "tradeSpans", tradeSpans.length, "trades", trades.length, "credits", stats.requests, "proof", proof?.ok, proof?.poolInKeys);
