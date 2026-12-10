// GET /api/replay handler, kept framework-free so it can be unit-tested.
import fartcoin from "../data/fixtures/fartcoin-2026-11-20.json" with { type: "json" };
import chadmas from "../data/fixtures/chadmas-gap-2026-12-08.json" with { type: "json" };
import { parseInput, rehearse, loadLive, loadFixture, InputError } from "./rehearse.mjs";
import { UpstreamError } from "./coingecko.mjs";
import { rateLimit, clientIp } from "./ratelimit.mjs";

export const DEMOS = { [fartcoin.id]: fartcoin, [chadmas.id]: chadmas };

export const DEMO_DEFAULT = {
  id: fartcoin.id,
  mint: fartcoin.mint,
  pool: fartcoin.pool.address,
  start: fartcoin.start,
  hours: fartcoin.hours,
  entry: fartcoin.candles[0].o,
  stop: Number((fartcoin.candles[0].o * 0.9).toPrecision(6)),
};

/** A long-tail pool where a real $654 sell printed 416 bps below a 2% stop. */
export const DEMO_GAP = {
  id: chadmas.id,
  mint: chadmas.mint,
  pool: chadmas.pool.address,
  start: chadmas.start,
  hours: chadmas.hours,
  entry: chadmas.candles[0].o,
  stop: 0.000264058,
};

/** Demo presets shown in the app, as string queries. */
export const DEMO_PRESETS = [
  { label: "FARTCOIN · wick", d: DEMO_DEFAULT },
  { label: "Chadmas · gap through", d: DEMO_GAP },
].map(({ label, d }) => ({
  label,
  query: { demo: d.id, stop: String(d.stop), entry: String(Number(d.entry.toPrecision(6))), start: String(d.start), hours: String(d.hours) },
}));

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

/**
 * Run a replay for a plain query object. Returns { status, body, cache }.
 * Rate limiting is the caller's job (see handleReplay).
 */
export async function runQuery(q, { now = Date.now() / 1000, fetchImpl, verify, beforeLive } = {}) {
  const demo = q.demo ? DEMOS[q.demo] : null;
  if (q.demo && !demo) return { status: 404, body: { error: "Unknown demo." } };

  let input;
  try {
    input = demo
      ? parseInput({ stop: q.stop, stopPct: q.stopPct, entry: q.entry, hours: String(demo.hours), start: String(demo.start), pool: demo.pool.address }, now)
      : parseInput(q, now);
  } catch (e) {
    if (e instanceof InputError) return { status: 400, body: { error: e.message } };
    throw e;
  }

  if (demo) {
    const r = await rehearse(input, loadFixture(demo), verify ? { verify } : undefined);
    return { status: 200, body: present(r, { kind: "replay", id: demo.id, capturedAt: demo.capturedAt }), cache: "public, max-age=300" };
  }

  if (beforeLive) {
    const blocked = beforeLive();
    if (blocked) return blocked;
  }
  try {
    const src = await loadLive(input, fetchImpl ? { fetchImpl } : undefined);
    const r = await rehearse(input, src, verify ? { verify } : undefined);
    if (r.error) return { status: 404, body: { ...present(r, { kind: "live" }), error: r.error } };
    return { status: 200, body: present(r, { kind: "live", fetchedAt: new Date().toISOString() }), cache: "private, max-age=60" };
  } catch (e) {
    if (e instanceof UpstreamError) {
      return {
        status: e.status === 429 ? 503 : 502,
        body: { error: "Live data is unavailable right now. The demo replay still works.", upstream: e.message },
      };
    }
    throw e;
  }
}

export async function handleReplay(request, opts = {}) {
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const out = await runQuery(q, {
    ...opts,
    beforeLive: () => {
      const rl = rateLimit(`replay:${clientIp(request)}`, { limit: 20, windowSec: 600 });
      if (rl.ok) return null;
      return {
        status: 429,
        body: { error: "Too many replays from this address. Try again in a few minutes, or use the demo." },
        headers: { "retry-after": String(rl.retryAfter) },
      };
    },
  });
  return json(out.status, out.body, { ...(out.cache ? { "cache-control": out.cache } : {}), ...(out.headers ?? {}) });
}
