// Stop-order Rehearsal: pure replay math. No I/O.
//
// Candles: { t, o, h, l, c, v }  (t = candle start, unix seconds, ascending)
// Trades:  { t, side: "buy" | "sell", price, usd, tx }  (price in USD per token)
//
// Every number here is OBSERVED from the pool's own candles and trades.
// Nothing here models a fill. See research/build-plan.md.

export const RULES = Object.freeze({
  GAP_THROUGH_BPS: 300, // a trigger print or opening gap this far below the stop is a gap-through
  WICK_MAX_CLOSES_BELOW: 2, // at most this many candle closes at or below the stop for a wick
  MIN_CANDLES: 12, // fewer candles in the window: abstain
});

export const VERDICTS = Object.freeze({
  no_touch: "Your stop was never reached in this window.",
  wick_only: "A brief wick. Price dipped through your stop and recovered above it.",
  gap_through: "Price gapped through your stop. A fill near the stop price was not on offer.",
  clean_stop_out: "Price broke your stop and stayed below it.",
  abstain: "Not enough data to judge this window honestly.",
});

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

/** Basis points the price sits below the stop. Positive = below the stop. */
export function gapBps(stop, price) {
  if (!isNum(stop) || !isNum(price) || stop <= 0) return null;
  return Math.round(((stop - price) / stop) * 1e4 * 100) / 100;
}

/** Simple return in percent, rounded to 2 dp. */
export function pct(from, to) {
  if (!isNum(from) || !isNum(to) || from <= 0) return null;
  return Math.round((to / from - 1) * 1e4) / 100;
}

/** Index of the first candle whose low is at or below the stop, or -1. */
export function findTriggerCandle(candles, stop) {
  return candles.findIndex((c) => isNum(c.l) && c.l <= stop);
}

/**
 * First print at or below the stop inside [from, to).
 * Prefers a sell (what a stop-sell would be). Falls back to any side, flagged.
 */
export function findTriggerPrint(trades, stop, from, to) {
  const inSpan = trades
    .filter((x) => x.t >= from && x.t < to && isNum(x.price) && x.price <= stop)
    .sort((a, b) => a.t - b.t);
  const sell = inSpan.find((x) => x.side === "sell");
  if (sell) return { ...sell, sideMatched: true };
  if (inSpan.length) return { ...inSpan[0], sideMatched: false };
  return null;
}

/** USD volume and count of trades priced at or below the stop in [from, to). */
export function depthBelow(trades, stop, from, to) {
  let usd = 0;
  let sellUsd = 0;
  let count = 0;
  for (const x of trades) {
    if (x.t < from || x.t >= to || !isNum(x.price) || x.price > stop) continue;
    count += 1;
    const v = isNum(x.usd) ? x.usd : 0;
    usd += v;
    if (x.side === "sell") sellUsd += v;
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  return { usd: r2(usd), sellUsd: r2(sellUsd), count };
}

/**
 * Replay one window.
 * @param {object} input
 * @param {Array} input.candles  candles for the window, ascending
 * @param {number} input.interval  candle length in seconds
 * @param {Array} input.trades  trades covering at least the trigger candle
 * @param {boolean} input.tradesComplete  false if the trade feed was capped
 * @param {number} input.stop  stop price, USD
 * @param {number} [input.entry]  entry price, USD (defaults to first open)
 */
export function replay({ candles, interval, trades = [], tradesComplete = true, stop, entry }) {
  const base = { stop, rules: RULES };
  if (!isNum(stop) || stop <= 0) return { ...base, verdict: "abstain", reason: "invalid_stop" };
  if (!Array.isArray(candles) || candles.length < RULES.MIN_CANDLES) {
    return { ...base, verdict: "abstain", reason: "too_few_candles" };
  }
  const first = candles[0];
  const last = candles[candles.length - 1];
  const entryPrice = isNum(entry) && entry > 0 ? entry : first.o;
  const window = {
    from: first.t,
    to: last.t + interval,
    candles: candles.length,
    open: first.o,
    low: Math.min(...candles.map((c) => c.l)),
    close: last.c,
  };
  const out = { ...base, entry: entryPrice, window };
  if (stop >= entryPrice) return { ...out, verdict: "abstain", reason: "stop_not_below_entry" };

  const i = findTriggerCandle(candles, stop);
  if (i < 0) {
    return { ...out, verdict: "no_touch", heldReturnPct: pct(entryPrice, last.c) };
  }
  const tc = candles[i];
  const from = tc.t;
  const to = tc.t + interval;
  const after = candles.slice(i);
  const closesBelow = after.filter((c) => c.c <= stop).length;
  const trigger = {
    candleIndex: i,
    candleStart: tc.t,
    candleOpen: tc.o,
    candleLow: tc.l,
    openGapBps: tc.o <= stop ? gapBps(stop, tc.o) : 0,
    lowGapBps: gapBps(stop, tc.l),
  };
  const common = {
    ...out,
    trigger,
    closesBelow,
    closedBelowAtEnd: last.c <= stop,
    heldReturnPct: pct(entryPrice, last.c),
  };

  if (!tradesComplete) return { ...common, verdict: "abstain", reason: "trades_incomplete" };
  const print = findTriggerPrint(trades, stop, from, to);
  if (!print) return { ...common, verdict: "abstain", reason: "no_trade_at_or_below_stop" };

  const printGap = gapBps(stop, print.price);
  const depth = depthBelow(trades, stop, print.t, to);
  const result = {
    ...common,
    print: { ...print, gapBps: printGap },
    depth,
    stoppedReturnPct: pct(entryPrice, print.price),
  };

  if (printGap >= RULES.GAP_THROUGH_BPS || trigger.openGapBps >= RULES.GAP_THROUGH_BPS) {
    return { ...result, verdict: "gap_through" };
  }
  if (closesBelow <= RULES.WICK_MAX_CLOSES_BELOW && !result.closedBelowAtEnd) {
    return { ...result, verdict: "wick_only" };
  }
  return { ...result, verdict: "clean_stop_out" };
}
