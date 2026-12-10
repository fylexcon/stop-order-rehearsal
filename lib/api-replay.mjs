// GET /api/replay handler, kept framework-free so it can be unit-tested.
import fartcoin from "../data/fixtures/fartcoin-2026-11-20.json" with { type: "json" };
import { parseInput, rehearse, loadLive, loadFixture, InputError } from "./rehearse.mjs";
import { UpstreamError } from "./coingecko.mjs";
import { rateLimit, clientIp } from "./ratelimit.mjs";

export const DEMOS = { [fartcoin.id]: fartcoin };

export const DEMO_DEFAULT = {
  id: fartcoin.id,
  mint: fartcoin.mint,
  pool: fartcoin.pool.address,
  start: fartcoin.start,
  hours: fartcoin.hours,
  entry: fartcoin.candles[0].o,
  stop: Number((fartcoin.candles[0].o * 0.9).toPrecision(6)),
};

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

/** Slim the result for the browser: candles for the chart, no raw trade lists. */
function present(r, source) {
  return {
    source,
    pool: r.pool,
    mint: r.mint,
    input: r.input,
    candles: r.candles?.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v]) ?? [],
    result: r.result,
    tradeSample: r.tradeSample,
    proof: r.proof,
    error: r.error ?? null,
  };
}

export async function handleReplay(request, { now = Date.now() / 1000, fetchImpl, verify } = {}) {
  const url = new URL(request.url);
  const q = Object.fromEntries(url.searchParams);
  const demo = q.demo ? DEMOS[q.demo] : null;
  if (q.demo && !demo) return json(404, { error: "Unknown demo." });

  let input;
  try {
    input = demo
      ? parseInput({ stop: q.stop, stopPct: q.stopPct, entry: q.entry, hours: String(demo.hours), start: String(demo.start), pool: demo.pool.address }, now)
      : parseInput(q, now);
  } catch (e) {
    if (e instanceof InputError) return json(400, { error: e.message });
    throw e;
  }

  if (demo) {
    const r = await rehearse(input, loadFixture(demo), verify ? { verify } : undefined);
    return json(200, present(r, { kind: "replay", id: demo.id, capturedAt: demo.capturedAt }), {
      "cache-control": "public, max-age=300",
    });
  }

  const rl = rateLimit(`replay:${clientIp(request)}`, { limit: 20, windowSec: 600 });
  if (!rl.ok) {
    return json(429, { error: "Too many replays from this address. Try again in a few minutes, or use the demo." }, {
      "retry-after": String(rl.retryAfter),
    });
  }
  try {
    const src = await loadLive(input, fetchImpl ? { fetchImpl } : undefined);
    const r = await rehearse(input, src, verify ? { verify } : undefined);
    if (r.error) return json(404, { ...present(r, { kind: "live" }), error: r.error });
    return json(200, present(r, { kind: "live", fetchedAt: new Date().toISOString() }), {
      "cache-control": "private, max-age=60",
    });
  } catch (e) {
    if (e instanceof UpstreamError) {
      return json(e.status === 429 ? 503 : 502, {
        error: "Live data is unavailable right now. The demo replay still works.",
        upstream: e.message,
      });
    }
    throw e;
  }
}
