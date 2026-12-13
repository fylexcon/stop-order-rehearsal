// Runs one rehearsal: resolve the pool, load candles, then load trades only
// around the trigger candle. Keeps the CoinGecko call budget to 3-5 credits per run.

import { replay, RULES } from "./replay.mjs";
import { BASE58, IncompleteCandlesError, poolForMint, getPool, getCandles, getTrades } from "./coingecko.mjs";
import { verifyTx } from "./solana.mjs";

export const INTERVAL = 900; // 15-minute candles
export const HOURS = [6, 12, 24, 48];
const EARLIEST = Date.UTC(2025, 0, 1) / 1000;

export class InputError extends Error {}

/** Validate and normalise query input. Throws InputError with a user-facing message. */
export function parseInput(q, now = Date.now() / 1000) {
  const mint = q.mint?.trim() || null;
  const pool = q.pool?.trim() || null;
  if (!mint && !pool) throw new InputError("Enter a token mint or a pool address.");
  if (mint && !BASE58.test(mint)) throw new InputError("That mint is not a valid Solana address.");
  if (pool && !BASE58.test(pool)) throw new InputError("That pool is not a valid Solana address.");
  const stopPct = q.stopPct == null || q.stopPct === "" ? null : Number(q.stopPct);
  if (stopPct !== null && !(stopPct > 0 && stopPct < 100)) throw new InputError("Stop % must be between 0 and 100.");
  const stop = stopPct !== null ? null : Number(q.stop);
  if (stopPct === null && (!Number.isFinite(stop) || stop <= 0)) throw new InputError("Stop price must be a positive number.");
  const entry = q.entry == null || q.entry === "" ? null : Number(q.entry);
  if (entry !== null && (!Number.isFinite(entry) || entry <= 0)) throw new InputError("Entry price must be a positive number.");
  if (entry !== null && stop !== null && stop >= entry) throw new InputError("The stop must be below the entry price.");
  const hours = Number(q.hours ?? 24);
  if (!HOURS.includes(hours)) throw new InputError(`Window must be one of ${HOURS.join(", ")} hours.`);
  if (q.start == null || q.start === "") throw new InputError("Pick a start time.");
  let start = Number(q.start);
  if (!Number.isFinite(start)) throw new InputError("Pick a start time.");
  // Round UP to the next 15-minute candle, so the window never starts before the time asked for.
  start = Math.ceil(start / INTERVAL) * INTERVAL;
  if (start < EARLIEST) throw new InputError("Start time is too far back.");
  if (start + hours * 3600 > now) throw new InputError("The window must end in the past.");
  return { mint, pool, stop, stopPct, entry, hours, start };
}

/** Load the data for a window from CoinGecko (live). */
export async function loadLive(input, opts) {
  let info;
  if (input.pool) {
    info = await getPool(input.pool, opts);
    if (!info) return { error: "pool_not_found" };
    if (input.mint && info.baseMint !== input.mint) return { error: "pool_mint_mismatch", pool: info };
  } else {
    info = await poolForMint(input.mint, opts);
    if (!info) return { error: "no_pool_for_mint" };
  }
  const mint = info.baseMint;
  const from = input.start;
  const to = input.start + input.hours * 3600;
  let candles;
  try {
    candles = await getCandles(info.address, mint, from, to, INTERVAL, opts);
  } catch (error) {
    if (!(error instanceof IncompleteCandlesError)) throw error;
    return { pool: info, mint, candles: [], candlesIncomplete: true };
  }
  return {
    pool: info,
    mint,
    candles,
    loadTrades: (a, b) => getTrades(info.address, mint, a, b, opts),
  };
}

/** Build a loader backed by a committed fixture (demo and fallback). */
export function loadFixture(fx) {
  return {
    pool: fx.pool,
    mint: fx.mint,
    candles: fx.candles,
    loadTrades: async (a, b) => {
      const covered = (fx.tradeSpans ?? []).some(([s, e]) => s <= a && e >= b);
      if (!covered) return { trades: [], complete: false, incomplete: "outside_sample", outsideSample: true };
      return { trades: fx.trades.filter((x) => x.t >= a && x.t < b), complete: true };
    },
  };
}

/** At most this many missing-candle runs are checked against trades (one call each). */
export const MAX_GAP_CHECKS = 2;

/**
 * CoinGecko leaves out candles for intervals without trades. When missing candles are
 * all that stop a verdict, check those runs against the pool's trades: a complete,
 * empty trade page proves the interval had no trades, so no price path is missing.
 * Returns the verified spans when every deciding run checks out, else null.
 */
async function checkGaps(result, source) {
  if (result.reason !== "candles_missing" || !result.coverage || !source.loadTrades) return null;
  const cut = result.observedTouchAt ?? Infinity;
  const runs = result.coverage.gaps.filter((g) => g.from < cut);
  if (!runs.length || runs.length > MAX_GAP_CHECKS) return null;
  for (const g of runs) {
    let t;
    try {
      t = await source.loadTrades(g.from, g.to);
    } catch {
      return null; // an unanswered check verifies nothing
    }
    if (!t.complete || t.trades.length) return null;
  }
  return runs;
}

/**
 * Run a rehearsal against a loaded source.
 * Without an entry, the entry (and a % stop) is the open of the candle at the requested
 * start. If CoinGecko has no candle there, the app abstains instead of silently using a
 * later open. `basis` says which price the entry and stop came from.
 */
export async function rehearse(input, source, { verify = verifyTx } = {}) {
  if (source.error) return { input, error: source.error, pool: source.pool ?? null };
  const { pool, mint, candles } = source;
  const opening = candles[0]?.t === input.start ? candles[0] : null;
  const basis = {
    entry: input.entry != null ? "entry" : "window_open",
    stop: input.stopPct != null ? (input.entry != null ? "pct_of_entry" : "pct_of_window_open") : "price",
    openAt: input.start,
  };
  const incomplete = source.candlesIncomplete ? "candles_incomplete" : null;
  const missingOpen = input.entry == null && !opening ? "opening_price_unavailable" : null;
  if (incomplete || missingOpen) {
    const result = { stop: input.stop, rules: RULES, verdict: "abstain", reason: incomplete ?? missingOpen, firstCandleAt: candles[0]?.t ?? null };
    return { input, pool, mint, candles, result, basis, tradeSample: null, proof: null };
  }
  let stop = input.stop;
  if (input.stopPct != null) {
    const base = input.entry ?? opening?.o;
    stop = base ? base * (1 - input.stopPct / 100) : NaN;
  }
  // The requested window, so missing first, middle or last candles count as gaps.
  const args = { candles, interval: INTERVAL, stop, entry: input.entry ?? undefined, from: input.start, to: input.start + input.hours * 3600 };
  let result = replay({ ...args, trades: [], tradesComplete: true });
  const verifiedEmpty = await checkGaps(result, source);
  if (verifiedEmpty) {
    args.verifiedEmpty = verifiedEmpty;
    result = replay({ ...args, trades: [], tradesComplete: true });
  }
  let tradeSample = null;
  if (result.trigger) {
    const from = result.trigger.candleStart;
    const t = await source.loadTrades(from, from + INTERVAL);
    tradeSample = {
      from,
      to: from + INTERVAL,
      count: t.trades.length,
      complete: t.complete,
      incomplete: t.incomplete ?? null,
      outsideSample: !!t.outsideSample,
    };
    result = replay({ ...args, trades: t.trades, tradesComplete: t.complete });
  }
  let proof = null;
  if (result.print?.tx) {
    proof = await verify(result.print.tx, pool.address);
  }
  return { input, pool, mint, candles, result, basis, tradeSample, proof };
}
