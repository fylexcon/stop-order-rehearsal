import { test } from "node:test";
import assert from "node:assert/strict";
import { replay, gapBps, pct, findTriggerCandle, findTriggerPrint, depthBelow, RULES } from "./replay.mjs";

const T0 = 1795176000; // 2026-11-20T12:00:00Z
const I = 900; // 15-minute candles

// 16 flat candles at 1.00 unless overridden: { index: [o, h, l, c] }
function candles(over = {}, n = 16) {
  return Array.from({ length: n }, (_, k) => {
    const [o, h, l, c] = over[k] ?? [1, 1.01, 0.99, 1];
    return { t: T0 + k * I, o, h, l, c, v: 1000 };
  });
}
const tr = (k, sec, side, price, usd, tx = `tx${k}_${sec}`) => ({ t: T0 + k * I + sec, side, price, usd, tx });

test("gapBps and pct are exact and null-safe", () => {
  assert.equal(gapBps(1, 0.97), 300);
  assert.equal(gapBps(0.9, 0.9), 0);
  assert.equal(gapBps(1, 1.02), -200);
  assert.equal(gapBps(0, 1), null);
  assert.equal(pct(0.0809333, 0.0755388), -6.67);
  assert.equal(pct(null, 1), null);
});

test("findTriggerCandle returns the first candle at or below the stop", () => {
  const c = candles({ 3: [1, 1, 0.9, 0.95], 5: [1, 1, 0.8, 0.9] });
  assert.equal(findTriggerCandle(c, 0.9), 3);
  assert.equal(findTriggerCandle(c, 0.85), 5);
  assert.equal(findTriggerCandle(c, 0.5), -1);
});

test("findTriggerPrint prefers the first sell and flags a non-sell fallback", () => {
  const trades = [tr(3, 10, "buy", 0.89, 50), tr(3, 20, "sell", 0.895, 40), tr(3, 5, "sell", 0.95, 10)];
  const p = findTriggerPrint(trades, 0.9, T0 + 3 * I, T0 + 4 * I);
  assert.equal(p.price, 0.895);
  assert.equal(p.sideMatched, true);
  const q = findTriggerPrint([tr(3, 10, "buy", 0.89, 50)], 0.9, T0 + 3 * I, T0 + 4 * I);
  assert.equal(q.sideMatched, false);
  assert.equal(findTriggerPrint([tr(4, 1, "sell", 0.8, 1)], 0.9, T0 + 3 * I, T0 + 4 * I), null);
});

test("depthBelow sums only trades at or below the stop inside the span", () => {
  const trades = [tr(3, 1, "sell", 0.9, 100), tr(3, 2, "buy", 0.85, 50.555), tr(3, 3, "sell", 0.91, 999), tr(4, 0, "sell", 0.8, 7)];
  assert.deepEqual(depthBelow(trades, 0.9, T0 + 3 * I, T0 + 4 * I), { usd: 150.56, sellUsd: 100, count: 2 });
});

test("no_touch: stop never reached", () => {
  const r = replay({ candles: candles(), interval: I, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "no_touch");
  assert.equal(r.heldReturnPct, 0);
});

test("wick_only: one dip through the stop, window closes above", () => {
  const c = candles({ 4: [1, 1, 0.88, 0.97] });
  const trades = [tr(4, 30, "sell", 0.895, 120), tr(4, 31, "sell", 0.88, 30), tr(4, 60, "buy", 0.9, 80)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "wick_only");
  assert.equal(r.print.price, 0.895);
  assert.equal(r.print.gapBps, 55.56);
  assert.deepEqual(r.depth, { usd: 230, sellUsd: 150, count: 3 });
  assert.equal(r.closesBelow, 0);
  assert.equal(r.stoppedReturnPct, -10.5);
  assert.equal(r.heldReturnPct, 0);
});

test("gap_through: the first print is 300+ bps below the stop", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.95] });
  const trades = [tr(4, 10, "sell", 0.873, 500)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.print.gapBps, 300);
  assert.equal(r.verdict, "gap_through");
});

test("gap_through: the trigger candle opens far below the stop", () => {
  const c = candles({ 4: [0.86, 0.95, 0.85, 0.94] });
  const trades = [tr(4, 10, "sell", 0.899, 500)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.trigger.openGapBps, 444.44);
  assert.equal(r.verdict, "gap_through");
});

test("clean_stop_out: price breaks the stop and the window closes below", () => {
  const over = {};
  for (let k = 6; k < 16; k++) over[k] = [0.89, 0.9, 0.85, 0.87];
  over[5] = [1, 1, 0.89, 0.89];
  const trades = [tr(5, 100, "sell", 0.898, 900)];
  const r = replay({ candles: candles(over), interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "clean_stop_out");
  assert.equal(r.closedBelowAtEnd, true);
  assert.equal(r.closesBelow, 11);
});

test("clean_stop_out: more than the wick limit of closes below, even if it recovers at the end", () => {
  const over = { 4: [1, 1, 0.88, 0.89], 5: [0.89, 0.9, 0.88, 0.89], 6: [0.89, 0.9, 0.88, 0.89] };
  const trades = [tr(4, 100, "sell", 0.899, 10)];
  const r = replay({ candles: candles(over), interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.closesBelow, RULES.WICK_MAX_CLOSES_BELOW + 1);
  assert.equal(r.closedBelowAtEnd, false);
  assert.equal(r.verdict, "clean_stop_out");
});

test("abstain: capped trade feed, missing trigger trade, too few candles, bad stop", () => {
  const c = candles({ 4: [1, 1, 0.88, 0.97] });
  assert.equal(replay({ candles: c, interval: I, trades: [tr(4, 1, "sell", 0.89, 1)], tradesComplete: false, stop: 0.9, entry: 1 }).reason, "trades_incomplete");
  assert.equal(replay({ candles: c, interval: I, trades: [], stop: 0.9, entry: 1 }).reason, "no_trade_at_or_below_stop");
  assert.equal(replay({ candles: candles({}, 5), interval: I, stop: 0.9 }).reason, "too_few_candles");
  assert.equal(replay({ candles: c, interval: I, stop: 1.2, entry: 1 }).reason, "stop_not_below_entry");
  assert.equal(replay({ candles: c, interval: I, stop: -1 }).reason, "invalid_stop");
});

test("entry defaults to the first candle open", () => {
  const r = replay({ candles: candles({ 0: [1.25, 1.3, 1.2, 1] }), interval: I, stop: 0.9 });
  assert.equal(r.entry, 1.25);
});
