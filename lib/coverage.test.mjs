// Missing candles: an absent CoinGecko candle is unknown price path, never "no touch".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseInput, rehearse, loadFixture } from "./rehearse.mjs";
import { runQuery } from "./api-replay.mjs";
import { clearCache } from "./coingecko.mjs";
import { resetRateLimits } from "./ratelimit.mjs";
import { candleCoverage, coverageNote, explainVerdict, verdictReason } from "./replay.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`../data/fixtures/${name}.json`, import.meta.url)));
const fx = load("fartcoin-2026-11-20");
const chadmas = load("chadmas-gap-2026-12-08");
const NOW = 1797000000;
const noVerify = async () => ({ ok: true, succeeded: true, poolInKeys: true });
const OPEN = fx.candles[0].o;
const TRIGGER = 64; // first FARTCOIN candle at or below a 10% stop

/** FARTCOIN with the candles at these indexes removed. */
const without = (...idx) => loadFixture({ ...fx, candles: fx.candles.filter((_, k) => !idx.includes(k)) });
const run = (q, source) => rehearse(parseInput({ pool: fx.pool.address, start: String(fx.start), hours: "24", ...q }, NOW), source, { verify: noVerify });
const touchQ = { stopPct: "10", entry: String(OPEN) }; // touched at candle 64
const deepQ = { stopPct: "50", entry: String(OPEN) }; // never touched

test("candleCoverage counts missing first, middle and last slots and merges runs", () => {
  const c = (k) => ({ t: 1000 * 900 + k * 900 });
  const cov = candleCoverage([c(1), c(2), c(5), c(6)], 900, 1000 * 900, 1000 * 900 + 8 * 900);
  assert.equal(cov.total, 8);
  assert.equal(cov.missing, 4);
  assert.deepEqual(cov.gaps.map((g) => [(g.from - 900000) / 900, (g.to - 900000) / 900]), [[0, 1], [3, 5], [7, 8]]);
});

test("missing opening candle without an entry still abstains on the missing open price", async () => {
  const { result } = await run({ stopPct: "10" }, without(0));
  assert.equal(result.verdict, "abstain");
  assert.equal(result.reason, "opening_price_unavailable");
});

test("missing opening candle with an entry: no 'No touch' and no first sell after the gap", async () => {
  // The judge's case: entry given, the opening 15-minute candle absent.
  const none = await run(deepQ, without(0));
  assert.equal(none.result.verdict, "abstain");
  assert.equal(none.result.reason, "candles_missing");
  assert.equal(none.result.heldReturnPct, undefined);
  assert.equal(explainVerdict(none.result), "Incomplete candle coverage: 1 of 96 15-minute intervals missing, so a touch can’t be ruled out.");
  assert.equal(verdictReason(none.result), explainVerdict(none.result));

  const touched = await run(touchQ, without(0));
  assert.equal(touched.result.verdict, "abstain");
  assert.equal(touched.result.reason, "candles_missing");
  assert.equal(touched.result.trigger, undefined, "no trigger candle is claimed");
  assert.equal(touched.result.print, undefined);
  assert.equal(touched.tradeSample, null, "no trade call is spent on an unjudgeable window");
  assert.match(explainVerdict(touched.result), /^Incomplete candle coverage: 1 of 96 15-minute intervals missing, 1 before the first observed touch, so an earlier touch can’t be ruled out\.$/);
});

test("a missing middle interval before the touch, or anywhere in an untouched window, abstains", async () => {
  for (const q of [deepQ, touchQ]) {
    const { result } = await run(q, without(5, 6, 30));
    assert.equal(result.verdict, "abstain");
    assert.equal(result.reason, "candles_missing");
    assert.equal(result.coverage.missing, 3);
    assert.deepEqual(result.coverage.gaps.map((g) => (g.from - fx.start) / 900), [5, 30]);
  }
  const { result } = await run(touchQ, without(5, 6, 30));
  assert.match(explainVerdict(result), /3 of 96 15-minute intervals missing, 3 before the first observed touch/);
  // A gap after the touch still blocks a "No touch" claim for a deeper stop.
  const late = await run(deepQ, without(90));
  assert.equal(late.result.reason, "candles_missing");
});

test("a gap after the trigger candle keeps the touch verdict and discloses it", async () => {
  const full = await run(touchQ, loadFixture(fx));
  for (const [idx, tail] of [[[TRIGGER + 10], false], [[95], true]]) {
    const { result } = await run(touchQ, without(...idx));
    assert.equal(result.verdict, "wick_only");
    assert.equal(result.print.slot, full.result.print.slot);
    assert.equal(result.print.gapBps, full.result.print.gapBps);
    assert.equal(result.stoppedReturnPct, full.result.stoppedReturnPct);
    const note = coverageNote(result);
    assert.equal(
      note,
      `Incomplete candle coverage: 1 of 96 15-minute intervals missing after the trigger candle, so candle closes${tail ? ", the window close" : ""} and the held return use observed candles only.`,
    );
    assert.ok(explainVerdict(result).endsWith(note));
    assert.ok(!verdictReason(result).includes(note), "the share-card title stays short");
    assert.equal(coverageNote(result, { short: true }), "Candle coverage: 1 of 96 15-minute intervals missing after the trigger");
  }
});

test("full coverage is unchanged: FARTCOIN 39.4 bps wick, no coverage note", async () => {
  const { result } = await run({ stop: "0.07284" }, loadFixture(fx));
  assert.equal(result.verdict, "wick_only");
  assert.equal(result.print.gapBps.toFixed(1), "39.4");
  assert.equal(result.coverage.missing, 0);
  assert.equal(result.coverage.total, 96);
  assert.equal(coverageNote(result), null);
  assert.doesNotMatch(explainVerdict(result), /coverage/i);
  const none = await run(deepQ, loadFixture(fx));
  assert.equal(none.result.verdict, "no_touch");
});

test("CHADMAS keeps its 415.8 bps gap through and discloses its one missing later candle", async () => {
  const input = parseInput({ pool: chadmas.pool.address, stop: "0.000264058", entry: String(chadmas.candles[0].o), start: String(chadmas.start), hours: String(chadmas.hours) }, NOW);
  const { result } = await rehearse(input, loadFixture(chadmas), { verify: noVerify });
  assert.equal(result.verdict, "gap_through");
  assert.equal(result.print.gapBps.toFixed(1), "415.8");
  assert.equal(result.coverage.missing, 1);
  assert.equal(result.coverage.total, 48);
  assert.match(explainVerdict(result), /Incomplete candle coverage: 1 of 48 15-minute intervals missing after the trigger candle, so candle closes and the held return use observed candles only\.$/);
});


test("live path in the judge's shape: dropped opening candle + entry abstains with no trade call", async () => {
  process.env.COINGECKO_API_KEY = "test-key";
  clearCache();
  resetRateLimits();
  const MINT = fx.mint;
  const POOL = fx.pool.address;
  const calls = [];
  const json = (d) => ({ ok: true, status: 200, json: async () => d });
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    if (u.pathname.endsWith(`/pools/${POOL}`)) {
      return json({ data: { attributes: { address: POOL, name: "FARTCOIN / SOL", reserve_in_usd: "1" }, relationships: { base_token: { data: { id: `solana_${MINT}` } } } } });
    }
    if (u.pathname.endsWith("/ohlcv/minute")) {
      // CoinGecko's list without the opening 15-minute candle.
      return json({ data: { attributes: { ohlcv_list: fx.candles.slice(1).map((c) => [c.t, c.o, c.h, c.l, c.c, c.v]).reverse() } } });
    }
    return json({ data: [], meta: { next_cursor: null } });
  };
  for (const stopPct of ["10", "50"]) {
    calls.length = 0;
    clearCache();
    const q = { start: String(fx.start), hours: "24", entry: String(OPEN), stopPct, mint: MINT, pool: POOL, size: "100" };
    const out = await runQuery(q, { fetchImpl, verify: noVerify, ip: `judge-${stopPct}`, now: NOW });
    assert.equal(out.status, 200);
    assert.equal(out.body.result.verdict, "abstain");
    assert.equal(out.body.result.reason, "candles_missing");
    assert.equal(out.body.result.coverage.missing, 1);
    assert.equal(out.body.tradeSample, null);
    assert.equal(calls.length, 2, "pool and candles only");
    assert.match(explainVerdict(out.body.result), /^Incomplete candle coverage: 1 of 96 15-minute intervals missing/);
  }
});
