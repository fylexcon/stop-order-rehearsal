// Backfill the Solana slot (CoinGecko block_number) into a committed fixture's trades,
// so same-second trades keep their on-chain order. Refetches each stored trade span.
// Usage: node --env-file=.env scripts/add-slots.mjs <fixture-id>
import { readFileSync, writeFileSync } from "node:fs";
import { getTrades, byTime, stats } from "../lib/coingecko.mjs";

const id = process.argv[2];
const file = new URL(`../data/fixtures/${id}.json`, import.meta.url);
const fx = JSON.parse(readFileSync(file, "utf8"));
const key = (t) => `${t.tx}|${t.side}|${t.price}`;
const slots = new Map();
for (const [s, e] of fx.tradeSpans) {
  const r = await getTrades(fx.pool.address, fx.mint, s, e);
  if (!r.complete) throw new Error(`span ${s} came back incomplete (${r.incomplete})`);
  for (const t of r.trades) slots.set(key(t), t.slot);
}
let missing = 0;
fx.trades = fx.trades.map(({ t, side, price, usd, tx }) => {
  const slot = slots.get(key({ tx, side, price }));
  if (slot == null) missing += 1;
  return { t, slot: slot ?? null, side, price, usd, tx };
});
fx.trades.sort(byTime);
fx.slotsAddedAt = new Date().toISOString();
writeFileSync(file, JSON.stringify(fx));
console.log(id, "trades", fx.trades.length, "missing slot", missing, "credits", stats.requests);
