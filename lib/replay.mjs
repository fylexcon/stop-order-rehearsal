// Stop-order Rehearsal: pure replay math. No I/O.
//
// Candles: { t, o, h, l, c, v }  (t = candle start, unix seconds, ascending)
// Trades:  { t, slot?, side: "buy" | "sell", price, usd, tx }  (price in USD per token)
//
// The trigger candle, the first sell at or below the stop, the gap and the depth are
// OBSERVED from the pool's own candles and trades. The two returns are hypothetical
// arithmetic on those prices. Nothing here models or promises a fill.
// See research/build-plan.md.
//
// Ordering: trades are ordered by second, then by Solana slot. CoinGecko does not
// publish the order inside one slot. A missing slot leaves the whole second unordered.

export const RULES = Object.freeze({
  GAP_THROUGH_BPS: 300, // a trigger print or opening gap this far below the stop is a gap-through
  WICK_MAX_CLOSES_BELOW: 2, // at most this many candle closes at or below the stop for a wick
  MIN_CANDLES: 12, // fewer candles in the window: abstain
});

export const VERDICTS = Object.freeze({
  no_touch: "Your stop was never reached in this window.",
  wick_only: "A brief wick. Price dipped through your stop and recovered above it.",
  gap_through: "Price gapped through your stop: the first sell at or below it, or the candle open, was at least 300 bps under the stop.",
  clean_stop_out: "Price broke your stop and stayed below it.",
  abstain: "Not enough data to judge this window honestly.",
});

const isNum = (x) => typeof x === "number" && Number.isFinite(x);
// Float noise only: 300 bps computed as 299.99999999999994 still counts as 300.
const EPS_BPS = 1e-7;

/** Unrounded basis points the price sits below the stop. Positive = below. */
export function rawGapBps(stop, price) {
  if (!isNum(stop) || !isNum(price) || stop <= 0) return null;
  return ((stop - price) / stop) * 1e4;
}

/** Basis points below the stop, rounded to 2 dp for display. Never compare this to a rule. */
export function gapBps(stop, price) {
  const raw = rawGapBps(stop, price);
  return raw === null ? null : Math.round(raw * 100) / 100;
}

/** The gap-through rule, applied to the unrounded gap. */
export const isGapThrough = (raw) => isNum(raw) && raw >= RULES.GAP_THROUGH_BPS - EPS_BPS;

export const hasSlot = (trade) => Number.isSafeInteger(trade.slot) && trade.slot >= 0;

/** Simple return in percent, rounded to 2 dp. */
export function pct(from, to) {
  if (!isNum(from) || !isNum(to) || from <= 0) return null;
  return Math.round((to / from - 1) * 1e4) / 100;
}

/** Index of the first candle whose low is at or below the stop, or -1. */
export function findTriggerCandle(candles, stop) {
  return candles.findIndex((c) => isNum(c.l) && c.l <= stop);
}

const atOrBelow = (x, stop, from, to) => x.t >= from && x.t < to && isNum(x.price) && x.price > 0 && x.price <= stop;

/**
 * The first SELL at or below the stop inside [from, to). Only a sell is what a
 * stop-sell would have met; buys at or below the stop are touch evidence only.
 * @returns {{ first: object[], buysAtOrBelow: number, slot?: number }} Possible first
 *   sells and the deciding slot, when known.
 */
export function findTriggerSells(trades, stop, from, to) {
  const hits = trades.filter((x) => atOrBelow(x, stop, from, to));
  const sells = hits.filter((x) => x.side === "sell");
  const buysAtOrBelow = hits.filter((x) => x.side === "buy").length;
  if (!sells.length) return { first: [], buysAtOrBelow };

  const second = Math.min(...sells.map((x) => x.t));
  const inSecond = sells.filter((x) => x.t === second);
  if (trades.some((x) => x.side === "sell" && x.t === second && !hasSlot(x))) {
    return { first: inSecond, buysAtOrBelow };
  }
  const slot = Math.min(...inSecond.map((x) => x.slot));
  return { first: inSecond.filter((x) => x.slot === slot), buysAtOrBelow, slot };
}

/**
 * Volume at or below the stop from the trigger slot to the end of the candle.
 * Unknown USD sizes are counted, never treated as $0.
 */
export function depthBelow(trades, stop, start, to) {
  let usd = 0;
  let sellUsd = 0;
  let count = 0;
  let sellCount = 0;
  let unknownUsd = 0;
  for (const x of trades) {
    if (!atOrBelow(x, stop, start.t, to)) continue;
    if (x.t === start.t && hasSlot(x) && hasSlot(start) && x.slot < start.slot) continue;
    count += 1;
    if (x.side === "sell") sellCount += 1;
    if (!isNum(x.usd)) {
      unknownUsd += 1;
      continue;
    }
    usd += x.usd;
    if (x.side === "sell") sellUsd += x.usd;
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  return { usd: r2(usd), sellUsd: r2(sellUsd), count, sellCount, unknownUsd };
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
  const openRaw = tc.o <= stop ? rawGapBps(stop, tc.o) : 0;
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
  const { first: tiedSells, buysAtOrBelow, slot } = findTriggerSells(trades, stop, from, to);
  if (!tiedSells.length) {
    return { ...common, buysAtOrBelow, verdict: "abstain", reason: buysAtOrBelow ? "no_sell_at_or_below_stop" : "no_trade_at_or_below_stop" };
  }

  const verdictFor = (raw) => {
    if (isGapThrough(raw) || isGapThrough(openRaw)) return "gap_through";
    if (closesBelow <= RULES.WICK_MAX_CLOSES_BELOW && !common.closedBelowAtEnd) return "wick_only";
    return "clean_stop_out";
  };
  const ranked = [...tiedSells].sort((a, b) => b.price - a.price);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  const tie =
    tiedSells.length > 1
      ? { count: tiedSells.length, gapBpsMin: gapBps(stop, best.price), gapBpsMax: gapBps(stop, worst.price), priceMin: worst.price, priceMax: best.price }
      : null;
  const print = tie
    ? { t: best.t, slot, side: "sell", price: null, usd: null, tx: null, gapBps: null, tie }
    : { ...best, gapBps: gapBps(stop, best.price), tie: null };
  const result = {
    ...common,
    buysAtOrBelow,
    print,
    depth: depthBelow(trades, stop, { t: best.t, slot }, to),
    stoppedReturnPct: tie ? null : pct(entryPrice, best.price),
    stoppedReturnRange: tie ? [pct(entryPrice, worst.price), pct(entryPrice, best.price)] : null,
  };

  const verdicts = new Set(tiedSells.map((x) => verdictFor(rawGapBps(stop, x.price))));
  if (verdicts.size > 1) {
    // Which tied sell came first decides the verdict, and the order is not published.
    return { ...result, verdict: "abstain", reason: "print_order_ambiguous" };
  }
  return { ...result, verdict: [...verdicts][0] };
}
