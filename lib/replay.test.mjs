import { test } from "node:test";
import assert from "node:assert/strict";
import {
  replay,
  explainVerdict,
  gapBps,
  rawGapBps,
  isGapThrough,
  pct,
  findTriggerCandle,
  findTriggerSells,
  depthBelow,
  parsePositionUsd,
  gapShortfallUsd,
  formatDollarShortfall,
  shortfallText,
  shortfallRangeText,
  RULES,
} from "./replay.mjs";

const T0 = 1795176000; // 2026-11-20T12:00:00Z
const I = 900; // 15-minute candles

// 16 flat candles at 1.00 unless overridden: { index: [o, h, l, c] }
function candles(over = {}, n = 16) {
  return Array.from({ length: n }, (_, k) => {
    const [o, h, l, c] = over[k] ?? [1, 1.01, 0.99, 1];
    return { t: T0 + k * I, o, h, l, c, v: 1000 };
  });
}
const tr = (k, sec, side, price, usd, tx = `tx${k}_${sec}`, slot) => ({ t: T0 + k * I + sec, side, price, usd, tx, ...(slot != null ? { slot } : {}) });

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

test("findTriggerSells only takes sells; buys at or below the stop are counted as touches", () => {
  const trades = [tr(3, 10, "buy", 0.89, 50), tr(3, 20, "sell", 0.895, 40), tr(3, 5, "sell", 0.95, 10)];
  const p = findTriggerSells(trades, 0.9, T0 + 3 * I, T0 + 4 * I);
  assert.equal(p.first.length, 1);
  assert.equal(p.first[0].price, 0.895);
  assert.equal(p.buysAtOrBelow, 1);
  const q = findTriggerSells([tr(3, 10, "buy", 0.89, 50)], 0.9, T0 + 3 * I, T0 + 4 * I);
  assert.deepEqual(q, { first: [], buysAtOrBelow: 1 });
  assert.equal(findTriggerSells([tr(4, 1, "sell", 0.8, 1)], 0.9, T0 + 3 * I, T0 + 4 * I).first.length, 0);
});

test("findTriggerSells orders same-second sells by slot, whatever order the API returned", () => {
  // Response order puts the later slot first (as CoinGecko did for FARTCOIN at 04:07:40).
  const trades = [tr(3, 40, "sell", 0.85, 600, "late", 249), tr(3, 40, "sell", 0.89, 300, "early", 246)];
  const p = findTriggerSells(trades, 0.9, T0 + 3 * I, T0 + 4 * I);
  assert.deepEqual(p.first.map((x) => x.tx), ["early"]);
});

test("findTriggerSells keeps sells in the same slot (or without a slot) tied", () => {
  const sameSlot = [tr(3, 40, "sell", 0.85, 600, "a", 249), tr(3, 40, "sell", 0.89, 300, "b", 249), tr(3, 41, "sell", 0.8, 1, "c", 251)];
  assert.deepEqual(findTriggerSells(sameSlot, 0.9, T0 + 3 * I, T0 + 4 * I).first.map((x) => x.tx).sort(), ["a", "b"]);
  const noSlot = [tr(3, 40, "sell", 0.85, 600, "a"), tr(3, 40, "sell", 0.89, 300, "b")];
  assert.equal(findTriggerSells(noSlot, 0.9, T0 + 3 * I, T0 + 4 * I).first.length, 2);
});

test("depthBelow sums only trades at or below the stop inside the span, and keeps unknown sizes unknown", () => {
  const trades = [tr(3, 1, "sell", 0.9, 100), tr(3, 2, "buy", 0.85, 50.555), tr(3, 3, "sell", 0.91, 999), tr(4, 0, "sell", 0.8, 7), tr(3, 4, "sell", 0.88, null)];
  assert.deepEqual(depthBelow(trades, 0.9, { t: T0 + 3 * I }, T0 + 4 * I), { usd: 150.56, sellUsd: 100, count: 3, sellCount: 2, unknownUsd: 1 });
});

test("depthBelow starts at the trigger slot, not at the start of its second", () => {
  const trades = [tr(3, 40, "sell", 0.85, 600, "before", 245), tr(3, 40, "sell", 0.89, 300, "trigger", 246), tr(3, 41, "sell", 0.88, 5, "after", 250)];
  assert.equal(depthBelow(trades, 0.9, { t: T0 + 3 * I + 40, slot: 246 }, T0 + 4 * I).count, 2);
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
  assert.deepEqual(r.depth, { usd: 230, sellUsd: 150, count: 3, sellCount: 2, unknownUsd: 0 });
  assert.equal(r.closesBelow, 0);
  assert.match(explainVerdict(r), /No candle closed at or below the stop\. The window ended above it\.$/);
  assert.equal(r.stoppedReturnPct, -10.5);
  assert.equal(r.heldReturnPct, 0);
});

test("gap_through: the first print is 300+ bps below the stop", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.95] });
  const trades = [tr(4, 10, "sell", 0.873, 500)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.print.gapBps, 300);
  assert.equal(r.verdict, "gap_through");
  assert.equal(explainVerdict(r), "The first qualifying sell printed at $0.87300, 300.0 bps below the stop, at least 300 bps, so it counts as a gap through. No candle closed at or below the stop. The window ended above it.");
});

test("gap_through: tied sells all 300+ bps below say so once, with closes", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.89] });
  const trades = [tr(4, 10, "sell", 0.86, 600, "a", 77), tr(4, 10, "sell", 0.87, 300, "b", 77)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "gap_through");
  assert.equal(explainVerdict(r), "Every possible first sell printed 333.3–444.4 bps below the stop ($0.86000 to $0.87000), at least 300 bps, so it counts as a gap through. 1 candle closed at or below the stop. The window ended above it.");
});

test("gap_through: the trigger candle opens far below the stop", () => {
  const c = candles({ 4: [0.86, 0.95, 0.85, 0.94] });
  const trades = [tr(4, 10, "sell", 0.899, 500)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.trigger.openGapBps, 444.44);
  assert.equal(r.verdict, "gap_through");
  assert.equal(explainVerdict(r), "The first qualifying sell was $0.89900, 11.1 bps below the stop. The trigger candle opened at least 300 bps below the stop. No candle closed at or below the stop. The window ended above it.");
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
  assert.match(explainVerdict(r), /11 candles closed at or below the stop, more than the 2 allowed for a wick\. The window ended below it\.$/);
});

test("one final close exactly at the stop is neither a recovery nor a close below it", () => {
  const c = candles({ 15: [1, 1, 0.9, 0.9] });
  const r = replay({ candles: c, interval: I, trades: [tr(15, 1, "sell", 0.9, 10)], stop: 0.9 });
  assert.equal(r.verdict, "clean_stop_out");
  assert.equal(explainVerdict(r), "The first qualifying sell was $0.90000, at the stop. 1 candle closed at or below the stop. The window ended at it.");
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
  assert.equal(replay({ candles: candles({}, 11), interval: I, stop: 0.9 }).reason, "too_few_candles");
  assert.notEqual(replay({ candles: candles({}, 12), interval: I, stop: 0.9 }).reason, "too_few_candles");
  assert.equal(replay({ candles: candles({}, 5), interval: I, stop: 0.9 }).reason, "too_few_candles");
  assert.equal(replay({ candles: c, interval: I, stop: 1.2, entry: 1 }).reason, "stop_not_below_entry");
  assert.equal(replay({ candles: c, interval: I, stop: -1 }).reason, "invalid_stop");
});

test("entry defaults to the first candle open", () => {
  const r = replay({ candles: candles({ 0: [1.25, 1.3, 1.2, 1] }), interval: I, stop: 0.9 });
  assert.equal(r.entry, 1.25);
});

test("a buy alone never produces a stop-sell verdict or return", () => {
  const c = candles({ 4: [1, 1, 0.5, 0.97] });
  const r = replay({ candles: c, interval: I, trades: [tr(4, 10, "buy", 0.5, 500)], stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "abstain");
  assert.equal(r.reason, "no_sell_at_or_below_stop");
  assert.equal(r.buysAtOrBelow, 1);
  assert.equal(r.print, undefined);
  assert.equal(r.stoppedReturnPct, undefined);
});

test("same-slot sells that disagree on the verdict abstain instead of picking by response order", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.97] });
  // 0.89 is 111 bps below a 0.9 stop (wick); 0.86 is 444 bps below (gap). Same slot: order unknown.
  const trades = [tr(4, 10, "sell", 0.86, 600, "a", 77), tr(4, 10, "sell", 0.89, 300, "b", 77)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "abstain");
  assert.equal(r.reason, "print_order_ambiguous");
  assert.deepEqual([r.print.tie.gapBpsMin, r.print.tie.gapBpsMax], [111.11, 444.44]);
  // Swapping the response order changes nothing.
  assert.deepEqual(replay({ candles: c, interval: I, trades: [...trades].reverse(), stop: 0.9, entry: 1 }), r);
});

test("same-slot sells that agree on the verdict keep it and report the range", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.97] });
  const trades = [tr(4, 10, "sell", 0.895, 600, "a", 77), tr(4, 10, "sell", 0.89, 300, "b", 77)];
  const r = replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  assert.equal(r.verdict, "wick_only");
  assert.equal(r.print.tie.count, 2);
  assert.match(explainVerdict(r), /Possible first sells ranged from \$0\.89000 to \$0\.89500 \(55\.6–111\.1 bps below the stop\)/);
  assert.equal(r.print.price, null);
  assert.equal(r.print.tx, null);
  assert.equal(r.stoppedReturnPct, null);
  assert.deepEqual(r.stoppedReturnRange, [-11, -10.5]);
});

test("sells within 0.05 bps of the stop read as at the stop, alone or in a tie", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.97] });
  const stop = 0.9;
  const near = 0.9 * (1 - 0.04e-4); // 0.04 bps below
  const single = replay({ candles: c, interval: I, trades: [tr(4, 10, "sell", near, 100)], stop, entry: 1 });
  assert.match(explainVerdict(single), /^The first qualifying sell was \$0\.90000, at the stop\. /);
  const tied = [tr(4, 10, "sell", stop, 600, "a", 77), tr(4, 10, "sell", 0.8959, 300, "b", 77)];
  const r = replay({ candles: c, interval: I, trades: tied, stop, entry: 1 });
  assert.equal(r.verdict, "wick_only");
  assert.match(explainVerdict(r), /\(from at the stop to 45\.6 bps below it\)\. /);
  const both = [tr(4, 10, "sell", stop, 600, "a", 77), tr(4, 10, "sell", near, 300, "b", 77)];
  assert.match(explainVerdict(replay({ candles: c, interval: I, trades: both, stop, entry: 1 })), /\(at the stop\)\. /);
});

test("a missing sell slot leaves all qualifying sells in the deciding second unordered", () => {
  const c = candles({ 4: [1, 1, 0.85, 0.97] });
  const sells = [tr(4, 10, "sell", 0.86, 600, "later", 102), tr(4, 10, "sell", 0.892, 50, "unknown"), tr(4, 10, "sell", 0.89, 300, "earlier", 100)];
  const run = (trades) => replay({ candles: c, interval: I, trades, stop: 0.9, entry: 1 });
  const result = run(sells);
  assert.equal(result.reason, "print_order_ambiguous");
  assert.equal(result.print.tie.count, 3);
  assert.deepEqual(result.stoppedReturnRange, [-14, -10.8]);
  assert.deepEqual(run([...sells].reverse()), result);
  assert.equal(run([sells[0], { ...sells[1], price: 0.91 }, sells[2]]).reason, "print_order_ambiguous");
  assert.equal(run([sells[0], { ...sells[1], t: sells[1].t + 1 }, sells[2]]).verdict, "wick_only");
});

test("the 300 bps rule uses the unrounded gap, for the print and for the open", () => {
  assert.equal(gapBps(100, 97.0004), 299.96);
  assert.equal(isGapThrough(rawGapBps(100, 97.00001)), false, "299.999 bps is not a gap even though it rounds to 300.00");
  assert.equal(isGapThrough(rawGapBps(100, 97.0001)), false, "299.99 bps");
  assert.equal(isGapThrough(rawGapBps(100, 97)), true, "300 bps");
  assert.equal(isGapThrough(rawGapBps(1, 0.97)), true, "300 bps with float noise");
  const stop = 100;
  const at = (printPrice, open) => {
    const c = Array.from({ length: 16 }, (_, k) => ({ t: T0 + k * I, o: 110, h: 111, l: 109, c: 110, v: 1 }));
    c[4] = { t: T0 + 4 * I, o: open, h: 111, l: 90, c: 110, v: 1 };
    return replay({ candles: c, interval: I, trades: [tr(4, 10, "sell", printPrice, 10)], stop, entry: 110 }).verdict;
  };
  assert.equal(at(97.00001, 110), "wick_only", "print 299.999 bps");
  assert.equal(at(97.0001, 110), "wick_only", "print 299.99 bps");
  assert.equal(at(97, 110), "gap_through", "print 300 bps");
  assert.equal(at(99.9, 97.0001), "wick_only", "open 299.99 bps");
  assert.equal(at(99.9, 97), "gap_through", "open 300 bps");
});

test("wick_only at exactly the closes-below limit, then recovery", () => {
  const over = { 4: [1, 1, 0.88, 0.89], 5: [0.89, 0.9, 0.88, 0.89] };
  const r = replay({ candles: candles(over), interval: I, trades: [tr(4, 100, "sell", 0.899, 10)], stop: 0.9, entry: 1 });
  assert.equal(r.closesBelow, RULES.WICK_MAX_CLOSES_BELOW);
  assert.equal(r.closedBelowAtEnd, false);
  assert.equal(r.verdict, "wick_only");
  assert.match(explainVerdict(r), /2 candles closed at or below the stop\. The window ended above it\.$/);
});

test("dollar shortfall converts basis-point gaps at the entered position size", () => {
  assert.equal(parsePositionUsd("1000"), 1000);
  assert.equal(parsePositionUsd(""), null);
  assert.equal(parsePositionUsd("-5"), null);
  assert.equal(parsePositionUsd("abc"), null);
  assert.equal(gapShortfallUsd(39.38, 1000), 3.938);
  assert.equal(formatDollarShortfall(0), "$0.00");
  assert.equal(formatDollarShortfall(0.004), "<$0.01");
  assert.equal(formatDollarShortfall(3.938), "$3.94");
  assert.equal(formatDollarShortfall(12450.2), "$12,450");
  assert.equal(shortfallText(39.38, 100), "$0.39 on $100");
  assert.equal(shortfallText(415.75, 1000), "$41.58 on $1,000");
  assert.equal(shortfallText(39.38, null), null);
  assert.equal(shortfallRangeText(0, 4.58, 1000), "$0.00–$0.46 on $1,000");
  assert.equal(shortfallRangeText(0, 0, 1000), "$0.00 on $1,000");

  const c = candles({ 4: [1, 1, 0.85, 0.95] });
  const gap = replay({ candles: c, interval: I, trades: [tr(4, 10, "sell", 0.873, 500)], stop: 0.9, entry: 1 });
  assert.equal(
    explainVerdict(gap, { positionUsd: 1000 }),
    "The first qualifying sell printed at $0.87300, 300.0 bps ($30.00 on $1,000) below the stop, at least 300 bps, so it counts as a gap through. No candle closed at or below the stop. The window ended above it.",
  );
  const tied = replay({
    candles: candles({ 4: [1, 1, 0.85, 0.97] }),
    interval: I,
    trades: [tr(4, 10, "sell", 0.895, 600, "a", 77), tr(4, 10, "sell", 0.89, 300, "b", 77)],
    stop: 0.9,
    entry: 1,
  });
  assert.match(
    explainVerdict(tied, { positionUsd: 1000 }),
    /55\.6–111\.1 bps \(\$5\.56–\$11\.11 on \$1,000\) below the stop/,
  );
});

test("price writes out the zeros for very small prices", async () => {
  const { price } = await import("./replay.mjs");
  assert.equal(price(6.5791e-10), "$0.00000000065791");
  assert.equal(price(0.000264058), "$0.00026406");
});
