import { test } from "node:test";
import assert from "node:assert/strict";
import { handleReplay, runQuery, DEMO_DEFAULT, LIVE_LIMIT } from "./api-replay.mjs";
import { resetRateLimits, rateLimit, bucketCount } from "./ratelimit.mjs";
import { clearCache, cg, cacheSize, BUDGET } from "./coingecko.mjs";
import { explainVerdict } from "./replay.mjs";

const NOW = 1797000000;
const ok = async () => ({ ok: true, succeeded: true, poolInKeys: true });
const req = (qs, ip = "1.2.3.4") => new Request(`http://x/api/replay?${new URLSearchParams(qs)}`, { headers: { "x-forwarded-for": ip } });

test("demo replay returns the fixture verdict with chart candles", async () => {
  const res = await handleReplay(req({ demo: DEMO_DEFAULT.id, stop: DEMO_DEFAULT.stop, entry: DEMO_DEFAULT.entry }), { now: NOW, verify: ok });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.source.kind, "replay");
  assert.equal(j.result.verdict, "wick_only");
  assert.equal(j.candles.length, 96);
  assert.equal(j.candles[0].length, 6);
  assert.equal(j.result.print.trades, undefined, "no raw trade list leaks into the response");
});

test("the FARTCOIN stop at $0.0735 recovered after nine closes outside the wick limit", async () => {
  const { body } = await runQuery({ demo: DEMO_DEFAULT.id, stop: "0.0735", entry: "0.0809333" }, { now: NOW, verify: ok });
  const r = body.result;
  assert.equal(r.verdict, "clean_stop_out");
  assert.equal(r.closesBelow, 9);
  assert.equal(r.window.close.toFixed(6), "0.075539");
  assert.equal(r.closedBelowAtEnd, false);
  assert.equal(explainVerdict(r), "The first qualifying sell was $0.073391, 14.8 bps below the stop. 9 candles closed at or below the stop, more than the 2 allowed for a wick. The window ended above it.");
});

test("bad input is a 400 with a readable message", async () => {
  const res = await handleReplay(req({ mint: "nope", stop: "1", start: "1795176000" }), { now: NOW });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /valid Solana address/);
});

test("unknown demo is a 404, including prototype keys", async () => {
  for (const demo of ["nope", "constructor", "__proto__", "toString", "hasOwnProperty"]) {
    const res = await handleReplay(req({ demo, stop: "1" }), { now: NOW });
    assert.equal(res.status, 404, demo);
  }
});

test("bad start values are a 400, not a crash", async () => {
  for (const start of ["abc", "", "NaN", "1e999"]) {
    const out = await runQuery({ mint: DEMO_DEFAULT.mint, stop: "0.07", start, hours: "24" }, { now: NOW });
    assert.equal(out.status, 400, start);
  }
});

test("share page, OG card and API share one per-IP live limit", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  const failing = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const q = { mint: DEMO_DEFAULT.mint, stop: "0.07", start: String(DEMO_DEFAULT.start), hours: "24" };
  // /r and /api/og call runQuery directly with the visitor's IP; /api/replay goes through handleReplay.
  for (let i = 0; i < LIVE_LIMIT.limit / 2; i++) await runQuery(q, { now: NOW, fetchImpl: failing, ip: "7.7.7.7" });
  for (let i = 0; i < LIVE_LIMIT.limit / 2; i++) await runQuery(q, { now: NOW, fetchImpl: failing, ip: "7.7.7.7" });
  const viaApi = await handleReplay(req(q, "7.7.7.7"), { now: NOW, fetchImpl: failing });
  assert.equal(viaApi.status, 429);
  const viaShare = await runQuery(q, { now: NOW, fetchImpl: failing, ip: "7.7.7.7" });
  assert.equal(viaShare.status, 429);
  // Demos never count.
  assert.equal((await runQuery({ demo: DEMO_DEFAULT.id, stop: String(DEMO_DEFAULT.stop) }, { now: NOW, verify: ok, ip: "7.7.7.7" })).status, 200);
});

test("one upstream budget caps CoinGecko calls for the whole instance", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  let calls = 0;
  const okFetch = async () => (calls++, { ok: true, status: 200, json: async () => ({ data: [] }) });
  for (let i = 0; i < BUDGET.limit; i++) await cg(`/budget/${i}`, {}, { fetchImpl: okFetch });
  await assert.rejects(cg("/budget/over", {}, { fetchImpl: okFetch }), (e) => e.status === 429);
  assert.equal(calls, BUDGET.limit);
  // Cache hits stay free after the budget is spent.
  await cg("/budget/0", {}, { fetchImpl: okFetch });
  assert.equal(calls, BUDGET.limit);
});

test("the response cache is bounded", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  const prev = BUDGET.limit;
  BUDGET.limit = 10_000;
  const okFetch = async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) });
  for (let i = 0; i < 1000; i++) await cg(`/many/${i}`, {}, { fetchImpl: okFetch });
  BUDGET.limit = prev;
  assert.ok(cacheSize() <= 400, `cache holds ${cacheSize()}`);
  resetRateLimits();
});

test("live replay is rate limited per IP", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  const failing = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const q = { mint: DEMO_DEFAULT.mint, stop: "0.07", start: String(DEMO_DEFAULT.start), hours: "24" };
  let last;
  for (let i = 0; i < 21; i++) last = await handleReplay(req(q, "9.9.9.9"), { now: NOW, fetchImpl: failing });
  assert.equal(last.status, 429);
  assert.ok(last.headers.get("retry-after"));
});

test("an upstream failure returns 502 and points to the demo, never a stack trace", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  const failing = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const res = await handleReplay(req({ mint: DEMO_DEFAULT.mint, stop: "0.07", start: String(DEMO_DEFAULT.start), hours: "24" }), { now: NOW, fetchImpl: failing });
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /demo/);
});

test("a mint CoinGecko does not know is a 404 with a readable reason, not an outage", async () => {
  resetRateLimits();
  clearCache();
  process.env.COINGECKO_API_KEY = "k";
  const notFound = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const res = await handleReplay(req({ mint: DEMO_DEFAULT.mint, stop: "0.07", start: String(DEMO_DEFAULT.start), hours: "24" }), { now: NOW, fetchImpl: notFound });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "no_pool_for_mint");
});

test("missing API key is reported as unavailable, not a crash", async () => {
  resetRateLimits();
  clearCache();
  delete process.env.COINGECKO_API_KEY;
  const res = await handleReplay(req({ mint: DEMO_DEFAULT.mint, stop: "0.07", start: String(DEMO_DEFAULT.start), hours: "24" }), { now: NOW });
  assert.equal(res.status, 502);
});

test("gap-through demo: a real $654 sell printed 416 bps below a 2% stop", async () => {
  const { DEMO_GAP } = await import("./api-replay.mjs");
  const res = await handleReplay(req({ demo: DEMO_GAP.id, stop: DEMO_GAP.stop }), { now: NOW, verify: ok });
  const j = await res.json();
  assert.equal(j.result.verdict, "gap_through");
  assert.equal(j.result.print.gapBps, 415.75);
  assert.equal(j.result.print.side, "sell");
  assert.equal(Math.round(j.result.print.usd), 654);
});

test("demo presets carry no pool, so editing a demo stop stays offline", async () => {
  const { DEMO_PRESETS } = await import("./api-replay.mjs");
  assert.equal(DEMO_PRESETS.length, 2);
  for (const p of DEMO_PRESETS) {
    assert.equal(p.query.pool, undefined);
    assert.equal((await handleReplay(req(p.query), { now: NOW, verify: ok })).status, 200);
  }
});

test("the rate-limit table is bounded", () => {
  resetRateLimits();
  for (let i = 0; i < 6000; i++) rateLimit(`ip:${i}`, { limit: 1, windowSec: 60, now: 0 });
  assert.ok(bucketCount() <= 5001);
  rateLimit("late", { limit: 1, windowSec: 60, now: 2 * 3600 * 1000 });
  assert.ok(bucketCount() < 10, "expired windows are dropped");
  resetRateLimits();
});
