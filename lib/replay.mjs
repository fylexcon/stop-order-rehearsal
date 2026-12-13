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
  wick_only: `No gap through, at most ${RULES.WICK_MAX_CLOSES_BELOW} candles closed at or below the stop, and the window ended above it.`,
  gap_through: `The trigger candle opened or the first qualifying sell printed at least ${RULES.GAP_THROUGH_BPS} bps below the stop.`,
  clean_stop_out: `No gap through, but more than ${RULES.WICK_MAX_CLOSES_BELOW} candles closed at or below the stop or the window ended at or below it.`,
  abstain: "Not enough data to judge this window honestly.",
});

const ABSTAIN_REASONS = {
  too_few_candles: `Fewer than ${RULES.MIN_CANDLES} candles with trades in this window.`,
  candles_incomplete: "Missing or invalid candle prices leave the price path incomplete.",
  trades_incomplete: "The trigger candle’s trade sample is incomplete. The first sell can’t be confirmed.",
  no_trade_at_or_below_stop: "The candle touched the stop, but no trade at or below it was returned.",
  no_sell_at_or_below_stop: "Only buys printed at or below the stop in the trigger candle.",
  print_order_ambiguous: "The earliest sells are tied. Their order would change the verdict.",
  opening_price_unavailable: "No candle at the window start. Enter an entry price to replay this window.",
  candles_missing: "Some 15-minute intervals in this window have no candle, so a touch in them can’t be ruled out.",
  closes_unconfirmed: "Some 15-minute intervals after the trigger have no candle, so the closes that separate a wick from a clean stop-out can’t be confirmed.",
  stop_not_below_entry: "The stop must be below the entry.",
  invalid_stop: "The stop price is not valid.",
};

const intervalsText = (n, cov) => `${n} of ${cov.total} ${cov.interval / 60}-minute intervals`;

/** Why missing candles stop the replay from judging the window. */
function missingCandlesReason({ coverage: cov, observedTouchAt }) {
  if (!cov) return ABSTAIN_REASONS.candles_missing;
  const lead = `Incomplete candle coverage: ${intervalsText(cov.missing, cov)} missing`;
  if (observedTouchAt == null) return `${lead}, so a touch can’t be ruled out.`;
  const before = cov.gaps.filter((g) => g.from < observedTouchAt).reduce((n, g) => n + (g.to - g.from) / cov.interval, 0);
  return `${lead}, ${before} before the first observed touch, so an earlier touch can’t be ruled out.`;
}

/**
 * Disclosure for a judged window whose candle coverage has holes. They all sit after
 * the trigger candle (earlier ones abstain), so the first sell stands, but
 * closes, the window close and the held return only count observed candles.
 * `short` is a one-line form for the share card.
 */
export function coverageNote(result, { short = false } = {}) {
  const cov = result?.coverage;
  if (!cov?.missing || result.verdict === "abstain") return null;
  if (short) return `Candle coverage: ${intervalsText(cov.missing, cov)} missing after the trigger`;
  const tail = cov.gaps.at(-1)?.to === cov.to;
  return `Incomplete candle coverage: ${intervalsText(cov.missing, cov)} missing after the trigger candle, so candle closes${tail ? ", the window close" : ""} and the held return use observed candles only.`;
}

/**
 * One-sentence reason for the verdict (the share-card title). Coverage notes are left
 * to explainVerdict and coverageNote so the title stays short.
 */
export function verdictReason(result) {
  const { verdict, stop } = result;
  if (verdict === "abstain" && result.reason === "candles_missing") return missingCandlesReason(result);
  if (verdict === "abstain" && result.reason === "closes_unconfirmed" && result.coverage) {
    return `Incomplete candle coverage: ${intervalsText(result.coverage.missing, result.coverage)} missing after the trigger, so the closes that separate a wick from a clean stop-out can’t be confirmed.`;
  }
  if (verdict === "abstain") return ABSTAIN_REASONS[result.reason] ?? VERDICTS.abstain;
  if (verdict === "gap_through") {
    const source = isGapThrough(rawGapBps(stop, result.trigger.candleOpen))
      ? "The trigger candle opened"
      : "The first qualifying sell printed";
    return `${source} at least ${RULES.GAP_THROUGH_BPS} bps below the stop.`;
  }
  if (verdict === "clean_stop_out" || verdict === "wick_only") return closesText(result, true);
  return VERDICTS[verdict];
}

/** Closes at or below the stop and where the window ended. */
function closesText({ closesBelow, closedBelowAtEnd, stop, window }, wickLimit = false) {
  const count = closesBelow === 0 ? "No candle" : closesBelow === 1 ? "1 candle" : `${closesBelow} candles`;
  const limit = wickLimit && closesBelow > RULES.WICK_MAX_CLOSES_BELOW ? `, more than the ${RULES.WICK_MAX_CLOSES_BELOW} allowed for a wick` : "";
  const end = !closedBelowAtEnd ? "above" : window.close === stop ? "at" : "below";
  return `${count} closed at or below the stop${limit}. The window ended ${end} it.`;
}

/** Keep the observed price consistent across charts, explanations and shared cards. */
export function price(p) {
  if (p == null || !Number.isFinite(p)) return "—";
  if (p >= 1000) return "$" + p.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (p >= 1) return "$" + p.toFixed(4);
  // Below a millionth, toPrecision switches to exponent form ("6.5791e-10"); write the zeros out instead.
  if (p > 0 && p < 1e-6) return "$" + p.toFixed(Math.min(20, 4 - Math.floor(Math.log10(p))));
  return "$" + p.toPrecision(5);
}

/** Parse a user-entered USD position size at the stop, or null if absent/invalid. */
export function parsePositionUsd(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Dollar shortfall below the stop for a gap in basis points at a USD position size. */
export function gapShortfallUsd(bps, positionUsd) {
  if (!isNum(bps) || !isNum(positionUsd) || positionUsd <= 0) return null;
  const amount = (positionUsd * Math.max(0, bps)) / 1e4;
  return Number.isFinite(amount) ? amount : null;
}

export function formatDollarShortfall(amount) {
  if (!isNum(amount) || amount < 0) return null;
  if (amount === 0) return "$0.00";
  if (amount < 0.01) return "<$0.01";
  if (amount >= 10000) return "$" + Math.round(amount).toLocaleString("en-US");
  return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatPositionSize(positionUsd) {
  if (!isNum(positionUsd) || positionUsd <= 0) return null;
  const whole = Math.abs(positionUsd - Math.round(positionUsd)) < 1e-9;
  return "$" + positionUsd.toLocaleString("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

export function shortfallText(bps, positionUsd, noun = "") {
  const amount = gapShortfallUsd(bps, positionUsd);
  const size = formatPositionSize(positionUsd);
  if (amount == null || !size) return null;
  return `${formatDollarShortfall(amount)}${noun ? ` ${noun}` : ""} on ${size}`;
}

export function shortfallRangeText(bpsMin, bpsMax, positionUsd, noun = "") {
  const lo = gapShortfallUsd(bpsMin, positionUsd);
  const hi = gapShortfallUsd(bpsMax, positionUsd);
  const size = formatPositionSize(positionUsd);
  if (lo == null || hi == null || !size) return null;
  const loStr = formatDollarShortfall(lo);
  const hiStr = formatDollarShortfall(hi);
  const suffix = `${noun ? ` ${noun}` : ""} on ${size}`;
  return loStr === hiStr ? `${loStr}${suffix}` : `${loStr}–${hiStr}${suffix}`;
}

// Gaps under 0.05 bps would print as "0.0 bps below", so call them "at the stop".
const atStop = (bps) => Math.abs(bps) < 0.05;
const gapText = (bps, positionUsd = null) => {
  if (atStop(bps)) return "at the stop";
  const sf = shortfallText(bps, positionUsd);
  return `${bps.toFixed(1)} bps${sf ? ` (${sf})` : ""} below the stop`;
};

function tieRange(tie, positionUsd = null) {
  const { gapBpsMin: lo, gapBpsMax: hi } = tie;
  if (atStop(hi)) return "at the stop";
  const sf = shortfallRangeText(lo, hi, positionUsd);
  if (atStop(lo)) return `from at the stop to ${hi.toFixed(1)} bps below it${sf ? ` (${sf})` : ""}`;
  return `${lo.toFixed(1)}–${hi.toFixed(1)} bps${sf ? ` (${sf})` : ""} below the stop`;
}

/**
 * Plain-English verdict summary. Optionally appends the dollar shortfall for
 * the entered position size alongside basis-point gaps.
 * @param {any} result
 * @param {{ positionUsd?: number | null }} [opts]
 */
export function explainVerdict(result, opts = {}) {
  const text = explainBase(result, opts);
  const note = coverageNote(result);
  return note ? `${text} ${note}` : text;
}

function explainBase(result, { positionUsd = null } = {}) {
  const sell = result.print;
  if (!sell) return verdictReason(result);
  const tie = sell.tie;
  let reason = verdictReason(result);
  if (result.verdict === "gap_through") {
    // Say once why it is a gap through, then describe closes like the other verdicts.
    const byOpen = isGapThrough(rawGapBps(result.stop, result.trigger.candleOpen));
    const closes = closesText(result);
    const rule = `at least ${RULES.GAP_THROUGH_BPS} bps, so it counts as a gap through`;
    if (byOpen) {
      reason = `The trigger candle opened at least ${RULES.GAP_THROUGH_BPS} bps below the stop. ${closes}`;
    } else if (tie) {
      return `Every possible first sell printed ${tieRange(tie, positionUsd)} (${price(tie.priceMin)} to ${price(tie.priceMax)}), ${rule}. ${closes}`;
    } else {
      return `The first qualifying sell printed at ${price(sell.price)}, ${gapText(sell.gapBps, positionUsd)}, ${rule}. ${closes}`;
    }
  }
  const lead = tie
    ? `Possible first sells ranged from ${price(tie.priceMin)} to ${price(tie.priceMax)} (${tieRange(tie, positionUsd)}).`
    : `The first qualifying sell was ${price(sell.price)}, ${gapText(sell.gapBps, positionUsd)}.`;
  return `${lead} ${reason}`;
}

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

/**
 * Which `interval` slots of [from, to) have no candle. CoinGecko leaves out intervals
 * without trades, but an absent candle is not proof of that (the trade feed comes from
 * the same provider, so it can't vouch for the hole either): a missing slot is unknown
 * price path.
 * @returns {{ from: number, to: number, interval: number, total: number, missing: number,
 *   gaps: { from: number, to: number }[] }}
 */
export function candleCoverage(candles, interval, from, to) {
  const have = new Set(candles.map((c) => c.t));
  const total = Math.max(0, Math.ceil((to - from) / interval));
  const gaps = [];
  let missing = 0;
  for (let k = 0; k < total; k++) {
    const t = from + k * interval;
    if (have.has(t)) continue;
    missing += 1;
    const last = gaps.at(-1);
    if (last && last.to === t) last.to = t + interval;
    else gaps.push({ from: t, to: t + interval });
  }
  return { from, to, interval, total, missing, gaps };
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
 * @param {number} [input.from]  requested window start (defaults to the first candle)
 * @param {number} [input.to]  requested window end, exclusive (defaults to after the last candle)
 */
export function replay({ candles, interval, trades = [], tradesComplete = true, stop, entry, from: windowFrom, to: windowTo }) {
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
  const coverage = candleCoverage(candles, interval, windowFrom ?? first.t, windowTo ?? last.t + interval);
  const out = { ...base, entry: entryPrice, window, coverage };
  if (stop >= entryPrice) return { ...out, verdict: "abstain", reason: "stop_not_below_entry" };

  const i = findTriggerCandle(candles, stop);
  if (i < 0) {
    // No observed touch only means "no touch" when every interval was observed.
    if (coverage.missing) return { ...out, verdict: "abstain", reason: "candles_missing", observedTouchAt: null };
    return { ...out, verdict: "no_touch", heldReturnPct: pct(entryPrice, last.c) };
  }
  const tc = candles[i];
  if (coverage.gaps.some((g) => g.from < tc.t)) {
    // A missing interval before the first observed touch may hide an earlier touch.
    return { ...out, verdict: "abstain", reason: "candles_missing", observedTouchAt: tc.t };
  }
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
  const verdict = [...verdicts][0];
  // "Wick only" rests on how few candles closed below the stop; a missing candle could hide another close below.
  if (verdict === "wick_only" && coverage.missing) return { ...result, verdict: "abstain", reason: "closes_unconfirmed" };
  return { ...result, verdict };
}
