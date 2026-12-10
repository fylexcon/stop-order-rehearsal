import { test } from "node:test";
import assert from "node:assert/strict";
import { handleReplay, DEMO_DEFAULT } from "./api-replay.mjs";
import { resetRateLimits } from "./ratelimit.mjs";
import { clearCache } from "./coingecko.mjs";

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

test("bad input is a 400 with a readable message", async () => {
  const res = await handleReplay(req({ mint: "nope", stop: "1", start: "1795176000" }), { now: NOW });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /valid Solana address/);
});

test("unknown demo is a 404", async () => {
  const res = await handleReplay(req({ demo: "nope", stop: "1" }), { now: NOW });
  assert.equal(res.status, 404);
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
