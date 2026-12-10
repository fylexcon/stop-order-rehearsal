import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseInput, rehearse, loadFixture, loadLive, InputError } from "./rehearse.mjs";
import { mapTrade, clearCache, stats } from "./coingecko.mjs";

const fx = JSON.parse(readFileSync(new URL("../data/fixtures/fartcoin-2026-11-20.json", import.meta.url)));
const MINT = fx.mint;
const POOL = fx.pool.address;
const NOW = 1797000000;
const noVerify = async () => ({ ok: true, succeeded: true, poolInKeys: true });

test("parseInput accepts a valid query and snaps start to 15 minutes", () => {
  const q = parseInput({ mint: MINT, stop: "0.07", entry: "0.08", hours: "24", start: String(fx.start + 100) }, NOW);
  assert.equal(q.start, fx.start);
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
  ];
  for (const [q, re] of bad) assert.throws(() => parseInput(q, NOW), (e) => e instanceof InputError && re.test(e.message));
});

test("fixture replay: FARTCOIN 20 Nov, 10% stop is a wick with an observed print 51 bps below", async () => {
  const entry = fx.candles[0].o;
  const r = await rehearse({ stop: entry * 0.9, entry, start: fx.start, hours: 24 }, loadFixture(fx), { verify: noVerify });
  assert.equal(r.result.verdict, "wick_only");
  assert.equal(r.result.print.gapBps, 51.19);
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
  assert.throws(() => parseInput({ pool: POOL, stopPct: "150", start: String(fx.start) }, NOW), /between 0 and 100/);
});

test("mapTrade picks the token side and price", () => {
  const row = (from, to) => ({
    attributes: {
      block_timestamp: "2026-11-20T12:13:26Z",
      from_token_address: from,
      to_token_address: to,
      price_from_in_usd: "0.08",
      price_to_in_usd: "130",
      volume_in_usd: "12.5",
      tx_hash: "sig",
    },
  });
  assert.deepEqual(mapTrade(row(MINT, "SOL"), MINT), { t: 1795176806, side: "sell", price: 0.08, usd: 12.5, tx: "sig", wallet: null });
  assert.equal(mapTrade(row("SOL", MINT), MINT).side, "buy");
  assert.equal(mapTrade(row("A", "B"), MINT), null);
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
          },
        }));
      return json({ data: rows, meta: {} });
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

test("live path: picks the highest-reserve pool and uses 3 CoinGecko calls", async () => {
  process.env.COINGECKO_API_KEY = "test-key";
  clearCache();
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
