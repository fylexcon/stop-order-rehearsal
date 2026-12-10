import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseInput, rehearse, loadFixture, loadLive, InputError } from "./rehearse.mjs";
import { mapTrade, getTrades, getCandles, clearCache, stats } from "./coingecko.mjs";
import { resetRateLimits } from "./ratelimit.mjs";

const fx = JSON.parse(readFileSync(new URL("../data/fixtures/fartcoin-2026-11-20.json", import.meta.url)));
const MINT = fx.mint;
const POOL = fx.pool.address;
const NOW = 1797000000;
const noVerify = async () => ({ ok: true, succeeded: true, poolInKeys: true });

test("parseInput accepts a valid query and rounds start UP to the next 15-minute candle", () => {
  const q = parseInput({ mint: MINT, stop: "0.07", entry: "0.08", hours: "24", start: String(fx.start - 60) }, NOW);
  assert.equal(q.start, fx.start);
  // 12:14 must not pull in the 12:00 candle.
  assert.equal(parseInput({ mint: MINT, stop: "0.07", hours: "24", start: String(fx.start + 14 * 60) }, NOW).start, fx.start + 900);
  assert.equal(parseInput({ mint: MINT, stop: "0.07", hours: "24", start: String(fx.start) }, NOW).start, fx.start);
  assert.equal(q.stop, 0.07);
  assert.equal(q.pool, null);
});

test("parseInput rejects bad input with readable messages", () => {
  const ok = { mint: MINT, stop: "0.07", start: String(fx.start), hours: "24" };
  const bad = [
    [{ ...ok, mint: "", pool: "" }, /mint or a pool/],
    [{ ...ok, mint: "not-a-mint!" }, /valid Solana address/],
    [{ ...ok, stop: "-1" }, /positive/],
    [{ ...ok, entry: "0.06" }, /below the entry/],
    [{ ...ok, hours: "5" }, /Window/],
    [{ ...ok, start: String(NOW) }, /end in the past/],
    [{ ...ok, start: "100" }, /too far back/],
    [{ ...ok, start: "abc" }, /start time/],
    [{ ...ok, start: "" }, /start time/],
  ];
  for (const [q, re] of bad) assert.throws(() => parseInput(q, NOW), (e) => e instanceof InputError && re.test(e.message));
});

test("fixture replay: FARTCOIN 20 Nov, 10% stop is a wick; the first sell by slot is 39 bps below", async () => {
  const entry = fx.candles[0].o;
  const r = await rehearse({ stop: entry * 0.9, entry, start: fx.start, hours: 24 }, loadFixture(fx), { verify: noVerify });
  assert.equal(r.result.verdict, "wick_only");
  // Four sells share 04:07:40 UTC; slot 471999246 is first, not the $605.88 sell CoinGecko lists first.
  assert.equal(r.result.print.slot, 471999246);
  assert.equal(r.result.print.side, "sell");
  assert.equal(Math.round(r.result.print.usd * 100) / 100, 299.74);
  assert.equal(r.result.print.gapBps, 39.37); // stop = open × 0.9 exactly (the demo rounds it to $0.07284: 39.38)
  assert.equal(r.result.print.tie, null);
  assert.equal(r.result.stoppedReturnPct, -10.35);
  assert.equal(r.result.closesBelow, 1);
  assert.equal(r.result.heldReturnPct, -6.67);
  assert.equal(r.tradeSample.complete, true);
  assert.equal(r.proof.ok, true);
});

test("fixture replay abstains outside the stored trade sample", async () => {
  const entry = fx.candles[0].o;
  const r = await rehearse({ stop: entry * 0.999, entry, start: fx.start, hours: 24 }, loadFixture(fx), { verify: noVerify });
  if (r.result.trigger && r.tradeSample.outsideSample) assert.equal(r.result.reason, "trades_incomplete");
});

test("stopPct is measured from the entry, or the window open when no entry is given", async () => {
  const q = parseInput({ pool: POOL, stopPct: "10", start: String(fx.start), hours: "24" }, NOW);
  assert.equal(q.stop, null);
  const r = await rehearse(q, loadFixture(fx), { verify: noVerify });
  assert.equal(r.result.stop, fx.candles[0].o * 0.9);
  assert.equal(r.result.verdict, "wick_only");
  assert.deepEqual(r.basis, { entry: "window_open", stop: "pct_of_window_open", openAt: fx.start });
  assert.throws(() => parseInput({ pool: POOL, stopPct: "150", start: String(fx.start) }, NOW), /between 0 and 100/);
});

test("mapTrade picks the token side and price", () => {
  const row = (from, to, extra = {}) => ({
    attributes: {
      block_timestamp: "2026-11-20T12:13:26Z",
      from_token_address: from,
      to_token_address: to,
      price_from_in_usd: "0.08",
      price_to_in_usd: "130",
      volume_in_usd: "12.5",
      tx_hash: "sig",
      block_number: 471000000,
      ...extra,
    },
  });
  assert.deepEqual(mapTrade(row(MINT, "SOL"), MINT), { t: 1795176806, slot: 471000000, side: "sell", price: 0.08, usd: 12.5, tx: "sig" });
  assert.equal(mapTrade(row("SOL", MINT), MINT).side, "buy");
  assert.equal(mapTrade(row("A", "B"), MINT), null);
  // A null USD price must not become a $0 sell; unknown volume stays unknown.
  assert.equal(mapTrade(row(MINT, "SOL", { price_from_in_usd: null }), MINT).invalid, true);
  assert.equal(mapTrade(row(MINT, "SOL", { price_from_in_usd: "0" }), MINT).invalid, true);
  assert.equal(mapTrade(row(MINT, "SOL", { volume_in_usd: null }), MINT).usd, null);
  assert.equal(mapTrade(row(MINT, "SOL", { block_timestamp: "nope" }), MINT).invalid, true);
});

// A fake CoinGecko that serves the fixture, to test the live path without the network.
function fakeFetch(calls) {
  return async (url, init) => {
    calls.push(url);
    assert.ok(init.headers["x-cg-pro-api-key"], "key sent server-side");
    const u = new URL(url);
    const json = (d) => ({ ok: true, status: 200, json: async () => d });
    if (u.pathname.endsWith(`/tokens/${MINT}/pools`)) {
      return json({
        data: [
          null,
          { attributes: { address: "small", name: "x", reserve_in_usd: "10" }, relationships: { base_token: { data: { id: `solana_${MINT}` } } } },
          { attributes: { address: POOL, name: "FARTCOIN / SOL", reserve_in_usd: "3000000" }, relationships: { base_token: { data: { id: `solana_${MINT}` } }, dex: { data: { id: "raydium" } } } },
        ],
      });
    }
    if (u.pathname.endsWith("/ohlcv/minute")) {
      return json({ data: { attributes: { ohlcv_list: fx.candles.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v]).reverse() } } });
    }
    if (u.pathname.endsWith("/trades/range")) {
      const from = Number(u.searchParams.get("from"));
      const to = Number(u.searchParams.get("to"));
      const rows = fx.trades
        .filter((t) => t.t >= from && t.t <= to)
        .map((t, k) => ({
          id: `${t.tx}_${k}`,
          attributes: {
            block_timestamp: new Date(t.t * 1000).toISOString(),
            from_token_address: t.side === "sell" ? MINT : "SOL",
            to_token_address: t.side === "sell" ? "SOL" : MINT,
            price_from_in_usd: String(t.price),
            price_to_in_usd: String(t.price),
            volume_in_usd: String(t.usd),
            tx_hash: t.tx,
            block_number: t.slot,
          },
        }));
      return json({ data: rows, meta: { next_cursor: null } });
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

test("live path: picks the highest-reserve pool and uses 3 CoinGecko calls", async () => {
  process.env.COINGECKO_API_KEY = "test-key";
  clearCache();
  resetRateLimits();
  const calls = [];
  const before = stats.requests;
  const entry = fx.candles[0].o;
  const input = { mint: MINT, pool: null, stop: entry * 0.9, entry, start: fx.start, hours: 24 };
  const src = await loadLive(input, { fetchImpl: fakeFetch(calls) });
  assert.equal(src.pool.address, POOL);
  const r = await rehearse(input, src, { verify: noVerify });
  assert.equal(r.result.verdict, "wick_only");
  assert.equal(stats.requests - before, 3);
  assert.ok(calls.every((u) => !u.includes("test-key")), "key never in the URL");
});

test("live path: an upstream error surfaces as an UpstreamError, not a crash", async () => {
  process.env.COINGECKO_API_KEY = "test-key";
  clearCache();
  const failing = async () => ({ ok: false, status: 429, json: async () => ({}) });
  await assert.rejects(loadLive({ mint: MINT, pool: null, start: fx.start, hours: 24 }, { fetchImpl: failing }), (e) => e.status === 429);
});

test("without an entry, a missing opening candle abstains instead of using a later open", async () => {
  const late = { ...fx, candles: fx.candles.slice(2) };
  for (const q of [
    { pool: POOL, stopPct: "10", start: String(fx.start), hours: "24" },
    { pool: POOL, stop: "0.07", start: String(fx.start), hours: "24" },
  ]) {
    const r = await rehearse(parseInput(q, NOW), loadFixture(late), { verify: noVerify });
    assert.equal(r.result.verdict, "abstain");
    assert.equal(r.result.reason, "opening_price_unavailable");
    assert.equal(r.result.firstCandleAt, fx.start + 1800);
  }
  // With an explicit entry the same window replays.
  const ok = await rehearse(parseInput({ pool: POOL, stopPct: "10", entry: "0.0809", start: String(fx.start), hours: "24" }, NOW), loadFixture(late), { verify: noVerify });
  assert.notEqual(ok.result.reason, "opening_price_unavailable");
  assert.equal(ok.basis.stop, "pct_of_entry");
});

test("a valid percentage stop with a sparse window still reports the missing opening price", async () => {
  const input = parseInput({ pool: POOL, stopPct: "10", start: String(fx.start), hours: "24" }, NOW);
  for (const candles of [[], fx.candles.slice(2, 10)]) {
    const { result } = await rehearse(input, loadFixture({ ...fx, candles }), { verify: noVerify });
    assert.equal(result.reason, "opening_price_unavailable");
  }
});

// Paged fake for trades/range: `pages` is a list of { rows, meta }.
const pagedFetch = (pages) => {
  let i = 0;
  return async () => ({ ok: true, status: 200, json: async () => pages[Math.min(i++, pages.length - 1)] });
};
const sellRow = (k) => ({
  id: `r${k}`,
  attributes: { block_timestamp: new Date((fx.start + k) * 1000).toISOString(), block_number: 1000 + k, from_token_address: MINT, to_token_address: "SOL", price_from_in_usd: "0.08", volume_in_usd: "1", tx_hash: `tx${k}` },
});

test("getTrades: complete only when the cursor explicitly ends within the 3-page cap", async () => {
  process.env.COINGECKO_API_KEY = "k";
  const run = async (pages) => {
    clearCache();
    resetRateLimits();
    return getTrades(POOL, MINT, fx.start, fx.start + 900, { fetchImpl: pagedFetch(pages) });
  };
  const p = (k, meta) => ({ data: [sellRow(k)], meta });
  const ended = await run([p(1, { next_cursor: "a" }), p(2, { next_cursor: "b" }), p(3, { next_cursor: null })]);
  assert.equal(ended.complete, true, "page 3 without a next cursor is complete");
  assert.equal(ended.trades.length, 3);
  const capped = await run([p(1, { next_cursor: "a" }), p(2, { next_cursor: "b" }), p(3, { next_cursor: "c" })]);
  assert.equal(capped.complete, false, "page 3 with a next cursor is capped");
  assert.equal(capped.incomplete, "page_cap");
  const noMeta = await run([{ data: [sellRow(1)] }]);
  assert.equal(noMeta.complete, false, "missing cursor metadata is not proof of completeness");
  assert.equal(noMeta.incomplete, "no_cursor_metadata");
  const bad = await run([{ data: [sellRow(1), { ...sellRow(2), attributes: { ...sellRow(2).attributes, price_from_in_usd: null } }], meta: { next_cursor: null } }]);
  assert.equal(bad.complete, false, "a row with no price makes the page incomplete");
  assert.equal(bad.invalid, 1);
});

test("malformed 200 responses become structured upstream errors", async () => {
  process.env.COINGECKO_API_KEY = "k";
  clearCache();
  resetRateLimits();
  const notJson = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("bad"); } });
  await assert.rejects(getTrades(POOL, MINT, fx.start, fx.start + 900, { fetchImpl: notJson }), (e) => e.status === 502 && /unreadable/.test(e.message));
  clearCache();
  await assert.rejects(getTrades(POOL, MINT, fx.start, fx.start + 900, { fetchImpl: pagedFetch([{ data: "x" }]) }), (e) => e.status === 502 && /trade/.test(e.message));
  clearCache();
  await assert.rejects(getCandles(POOL, MINT, fx.start, fx.start + 3600, 900, { fetchImpl: pagedFetch([{ data: {} }]) }), (e) => e.status === 502 && /candle/.test(e.message));
  clearCache();
});

test("a candle missing any OHLC price makes a live rehearsal abstain", async () => {
  process.env.COINGECKO_API_KEY = "test-key";
  for (const column of [1, 2, 3, 4]) {
    clearCache();
    resetRateLimits();
    const input = { mint: MINT, stop: 0.5, entry: 1, start: fx.start, hours: 24 };
    const ordinary = fakeFetch([]);
    const source = await loadLive(input, { fetchImpl: async (url, init) => {
      if (!url.includes("/ohlcv/")) return ordinary(url, init);
      const candles = fx.candles.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v]);
      candles[5][column] = null;
      return Response.json({ data: { attributes: { ohlcv_list: candles } } });
    } });
    assert.equal((await rehearse(input, source, { verify: noVerify })).result.reason, "candles_incomplete");
  }
});
