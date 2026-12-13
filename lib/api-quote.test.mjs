import test from "node:test";
import assert from "node:assert/strict";
import { createQuoteHandler, rawAmount } from "./api-quote.mjs";
import { compareStop, describeImpact } from "./quote.mjs";
import recorded from "../tests/fixtures/jupiter.json" with { type: "json" };

// Selected fields recorded from Jupiter's token search and taker-free Swap V2 responses.
const { token, USDC, SOL } = recorded;
const request = (changes = {}) => new Request("http://localhost/api/quote?" + new URLSearchParams({
  mint: token.id, size: "100", stop: "0.07284", output: "USDC", ...changes,
}));

function setup(order = () => Response.json(USDC), metadata = [token]) {
  const calls = [];
  let time = Date.parse(recorded.capturedAt);
  const handle = createQuoteHandler({
    now: () => time,
    fetchImpl: async (url, init) => {
      const { pathname, searchParams } = new URL(url);
      calls.push({ pathname, params: Object.fromEntries(searchParams), init });
      return pathname === "/tokens/v2/search" ? Response.json(metadata) : order();
    },
  });
  return { calls, handle, advance: ms => time += ms };
}

test("Jupiter quote sizes a USD position at the stop and requests no transaction", async () => {
  const { handle, calls } = setup();
  const q = await (await handle(request())).json();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].params, { query: token.id });
  assert.equal(calls[1].pathname, "/swap/v2/order");
  assert.deepEqual(calls[1].params, { inputMint: token.id, outputMint: USDC.outputMint, amount: USDC.inAmount });
  assert.equal(calls[0].init.signal, calls[1].init.signal);
  assert.ok(calls[1].init.signal instanceof AbortSignal);
  assert.deepEqual(q, {
    tokens: 1372.872048, out: 78.513249, impact: -0.44250027151308485, venues: ["JupiterZ"],
    quotedAt: Date.parse(recorded.capturedAt), fill: USDC.outUsdValue / 1372.872048,
  });
  assert.equal(compareStop(q.fill, 0.07284), "21.50% below your stop.");
  assert.equal(describeImpact(q.impact), "Cost to you (worse than reference)");
  assert.equal(describeImpact(0.18), "Better than reference price");
  assert.equal(describeImpact(-0.001), "At reference price");
  assert.equal(describeImpact(null), null);
});

test("SOL proceeds use nine decimals and Jupiter's USD value for the comparison", async () => {
  const { handle, calls } = setup(() => Response.json(SOL));
  const q = await (await handle(request({ output: "SOL" }))).json();
  assert.equal(calls[1].params.outputMint, SOL.outputMint);
  assert.equal(q.out, 1.367769193);
  assert.equal(q.fill, SOL.outUsdValue / q.tokens);
  assert.equal(compareStop(q.fill, q.fill / 2), "100.00% above your stop.");
  assert.match(compareStop(q.fill, q.fill), /same/);
});

test("token units are rounded down exactly, including scientific notation and large integers", () => {
  assert.equal(rawAmount(0.29, 0.01, 0), 29n);
  assert.equal(rawAmount(1, 3, 2), 33n);
  assert.equal(rawAmount(100, 1e-8, 9), 10000000000000000000n);
});

test("cache preserves quote time, separates pairs and sizes and expires at 30 seconds", async () => {
  const { handle, calls, advance } = setup();
  const q = await (await handle(request())).json();
  advance(29_999);
  assert.deepEqual(await (await handle(request())).json(), q);
  assert.equal(calls.length, 2);
  advance(1);
  assert.equal((await (await handle(request())).json()).quotedAt, q.quotedAt + 30_000);
  assert.equal((await handle(request({ output: "SOL" }))).status, 503);
  assert.equal((await handle(request({ size: "10" }))).status, 503);
  assert.equal(calls.length, 5);
});

test("invalid or identical mints, unknown outputs and invalid sizes never reach Jupiter", async () => {
  const { handle, calls } = setup();
  for (const changes of [{ mint: "bad" }, { mint: USDC.outputMint }, { output: "__proto__" }, { size: "-1" }, { stop: "Infinity" }]) {
    assert.equal((await handle(request(changes))).status, 400);
  }
  assert.equal(calls.length, 0);
  for (const size of ["1e-10", "1e40"]) assert.equal((await handle(request({ size }))).status, 400);
  assert.equal(calls.length, 1);
});

test("missing mint metadata, no route, timeout, malformed and rate-limited responses are graceful", async () => {
  const missing = setup(undefined, [{ ...token, id: SOL.outputMint }]);
  assert.equal((await missing.handle(request())).status, 422);
  assert.equal(missing.calls.length, 1);
  const noRoute = setup(() => Response.json({ routePlan: [] }));
  assert.match((await (await noRoute.handle(request())).json()).error, /no route/);
  for (const order of [
    () => { throw new DOMException("timeout", "TimeoutError"); },
    () => Response.json({ ...USDC, outAmount: "-1" }),
    () => new Response("busy", { status: 429 }),
  ]) {
    const response = await setup(order).handle(request());
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /unavailable/);
  }
});
