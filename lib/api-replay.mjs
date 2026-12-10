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
    basis: r.basis ?? null,
    tradeSample: r.tradeSample,
    proof: r.proof,
    error: r.error ?? null,
  };
}

export const LIVE_LIMIT = { limit: 20, windowSec: 600 };

/**
 * Per-IP guard for live replays. Every live entry point (/api/replay, the /r share
 * page and the /api/og card) goes through runQuery, so they share this one limit,
 * and coingecko.mjs adds one shared upstream budget per server instance on top.
 */
function liveGuard(ip) {
  const rl = rateLimit(`live:${ip || "unknown"}`, LIVE_LIMIT);
  if (rl.ok) return null;
  return {
    status: 429,
    body: { error: "Too many live replays from this address. Try again in a few minutes, or use a recorded demo." },
    headers: { "retry-after": String(rl.retryAfter) },
  };
}

/**
 * Run a replay for a plain query object. Returns { status, body, cache, headers }.
 * Live runs are rate limited by `ip` (pass clientIp(request) or the request headers' IP).
 * @param {Record<string, string>} q
 * @param {{ now?: number, fetchImpl?: typeof fetch, verify?: (sig: string, pool: string) => Promise<any>, ip?: string }} [opts]
 * @returns {Promise<{ status: number, body: any, cache?: string, headers?: Record<string, string> }>}
 */
export async function runQuery(q, { now = Date.now() / 1000, fetchImpl, verify, ip } = {}) {
  const demo = q.demo ? (Object.hasOwn(DEMOS, q.demo) ? DEMOS[q.demo] : null) : null;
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

  const blocked = liveGuard(ip);
  if (blocked) return blocked;
  try {
    const src = await loadLive(input, fetchImpl ? { fetchImpl } : undefined);
    const r = await rehearse(input, src, verify ? { verify } : undefined);
    if (r.error) return { status: 404, body: { ...present(r, { kind: "live" }), error: r.error } };
    return { status: 200, body: present(r, { kind: "live", fetchedAt: new Date().toISOString() }), cache: "private, max-age=60" };
  } catch (e) {
    if (e instanceof UpstreamError) {
      return {
        status: e.status === 429 ? 503 : 502,
        body: {
          error: e.status === 429 ? "Live data is busy right now. Try again shortly; the recorded demos still work." : "Live data is unavailable right now. The recorded demos still work.",
          upstream: e.message,
        },
      };
    }
    throw e;
  }
}

export async function handleReplay(request, opts = {}) {
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const out = await runQuery(q, { ...opts, ip: clientIp(request) });
  return json(out.status, out.body, { ...(out.cache ? { "cache-control": out.cache } : {}), ...(out.headers ?? {}) });
}
