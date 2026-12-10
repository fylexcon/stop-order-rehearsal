import { rateLimit } from "./ratelimit.mjs";
import { hasSlot } from "./replay.mjs";
// Server-only CoinGecko onchain client. Never import this from client components.
// The API key is read from process.env at call time and is only sent to CoinGecko.

const BASE = "https://pro-api.coingecko.com/api/v3";
const ROOT = "/onchain/networks/solana";
const TIMEOUT_MS = 12_000;
const MAX_TRADE_PAGES = 3;
const MAX_CACHE_ENTRIES = 400;

// One shared upstream budget per server instance, whatever route triggered the call
// (/api/replay, /r share pages, /api/og cards). Cache hits are free.
export const BUDGET = { limit: Number(process.env.COINGECKO_CALLS_PER_10MIN) || 150, windowSec: 600 };

const cache = new Map(); // url -> { at, ttl, data }
export const stats = { requests: 0, cacheHits: 0, errors: 0 };

export class UpstreamError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export class IncompleteCandlesError extends UpstreamError {
  constructor() {
    super("CoinGecko sent a candle without a timestamp or valid OHLC prices", 502);
  }
}

export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function key() {
  const k = process.env.COINGECKO_API_KEY;
  if (!k) throw new UpstreamError("COINGECKO_API_KEY is not set", 503);
  return k;
}

/**
 * GET a CoinGecko onchain path with caching.
 * @param {string} path  path below /api/v3
 * @param {Record<string, string|number>} query
 * @param {{ ttl?: number, fetchImpl?: typeof fetch }} opts  ttl in seconds
 */
export async function cg(path, query = {}, { ttl = 600, fetchImpl = fetch } = {}) {
  const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString();
  const url = `${BASE}${path}${qs ? `?${qs}` : ""}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < hit.ttl * 1000) {
    stats.cacheHits += 1;
    return hit.data;
  }
  const budget = rateLimit("coingecko:upstream", BUDGET);
  if (!budget.ok) throw new UpstreamError("Live data budget for this server is used up for now", 429);
  stats.requests += 1;
  let res;
  try {
    res = await fetchImpl(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": key() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    stats.errors += 1;
    if (e instanceof UpstreamError) throw e;
    throw new UpstreamError("CoinGecko did not respond", 504);
  }
  if (!res.ok) {
    stats.errors += 1;
    throw new UpstreamError(`CoinGecko returned HTTP ${res.status}`, res.status === 429 ? 429 : res.status === 404 ? 404 : 502);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    stats.errors += 1;
    throw new UpstreamError("CoinGecko sent an unreadable response", 502);
  }
  remember(url, { at: Date.now(), ttl, data });
  return data;
}

/** Bounded cache: drop expired entries, then the oldest, past MAX_CACHE_ENTRIES. */
function remember(url, entry) {
  cache.delete(url);
  cache.set(url, entry);
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.at >= v.ttl * 1000) cache.delete(k);
  while (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
}

export const cacheSize = () => cache.size;

export function clearCache() {
  cache.clear();
}

/** A finite number, or null. null, "" and missing stay unknown (Number(null) would be 0). */
const num = (x) => {
  if (typeof x !== "number" && (typeof x !== "string" || !x.trim())) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
/** A strictly positive price, or null. */
const pos = (x) => {
  const n = num(x);
  return n !== null && n > 0 ? n : null;
};
const shapeError = (what) => new UpstreamError(`CoinGecko sent an unexpected ${what} response`, 502);
const idMint = (rel) => String(rel?.data?.id ?? "").replace(/^solana_/, "");

function poolInfo(p) {
  const a = p?.attributes;
  if (typeof a?.address !== "string" || !a.address) return null;
  return {
    address: a.address,
    name: a.name,
    dex: p.relationships?.dex?.data?.id ?? null,
    baseMint: idMint(p.relationships?.base_token),
    quoteMint: idMint(p.relationships?.quote_token),
    reserveUsd: num(a.reserve_in_usd),
    createdAt: a.pool_created_at ?? null,
  };
}

/** CoinGecko answers 404 for addresses it does not know: treat that as "not found". */
async function orNull(p) {
  try {
    return await p;
  } catch (e) {
    if (e instanceof UpstreamError && e.status === 404) return null;
    throw e;
  }
}

/**
 * The highest-reserve pool, among the first page CoinGecko lists for this mint,
 * where the mint is the base token. Not a market-wide "deepest pool" search.
 */
export async function poolForMint(mint, opts) {
  const j = await orNull(cg(`${ROOT}/tokens/${mint}/pools`, { page: 1 }, { ttl: 3600, ...opts }));
  if (!j) return null;
  if (!Array.isArray(j.data)) throw shapeError("pool list");
  const pools = j.data.map(poolInfo).filter((p) => p?.baseMint === mint);
  if (!pools.length) return null;
  pools.sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0));
  return pools[0];
}

/** One pool by address. */
export async function getPool(address, opts) {
  const j = await orNull(cg(`${ROOT}/pools/${address}`, {}, { ttl: 3600, ...opts }));
  return j?.data ? poolInfo(j.data) : null;
}

/**
 * Candles in USD for the given token side, covering [from, to).
 * @returns {{ t:number,o:number,h:number,l:number,c:number,v:number|null }[]} ascending
 */
export async function getCandles(pool, mint, from, to, interval = 900, opts) {
  const aggregate = interval / 60;
  const limit = Math.min(1000, Math.ceil((to - from) / interval) + 2);
  const old = to < Date.now() / 1000 - 3600;
  const j = await cg(
    `${ROOT}/pools/${pool}/ohlcv/minute`,
    { aggregate, before_timestamp: to, limit, currency: "usd", token: mint },
    { ttl: old ? 86_400 : 60, ...opts },
  );
  const list = j?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) throw shapeError("candle");
  const candles = [];
  for (const row of list) {
    const t = Array.isArray(row) ? num(row[0]) : null;
    if (!Number.isSafeInteger(t)) throw new IncompleteCandlesError();
    if (t < from || t >= to) continue;
    const [, open, high, low, close, volume] = row;
    const o = pos(open), h = pos(high), l = pos(low), c = pos(close);
    if (o === null || h === null || l === null || c === null) throw new IncompleteCandlesError();
    candles.push({ t, o, h, l, c, v: num(volume) });
  }
  return candles.sort((a, b) => a.t - b.t);
}

/**
 * Map one CoinGecko trade row to the side of `mint`. Returns null for other pairs.
 * `slot` is the Solana block (CoinGecko's block_number): it orders trades that share
 * a second. Order inside one slot is not published, so equal slots stay tied.
 * A row for this mint without a usable time or a positive price comes back with
 * `invalid: true`, so the caller can refuse to treat the page as complete.
 * Unknown USD volume stays null (never 0).
 */
export function mapTrade(row, mint) {
  const a = row?.attributes ?? {};
  let side, rawPrice;
  if (a.from_token_address === mint) {
    side = "sell";
    rawPrice = a.price_from_in_usd;
  } else if (a.to_token_address === mint) {
    side = "buy";
    rawPrice = a.price_to_in_usd;
  } else return null;
  const ms = Date.parse(a.block_timestamp);
  const t = Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  const price = pos(rawPrice);
  const slot = num(a.block_number);
  const usd = num(a.volume_in_usd);
  const out = { t, slot, side, price, usd: usd !== null && usd >= 0 ? usd : null, tx: a.tx_hash ?? null };
  if (t === null || price === null || !out.tx) out.invalid = true;
  return out;
}

/** Display order: by second, then known slots first. Missing slots carry no execution order. */
export const byTime = (a, b) =>
  a.t - b.t || (hasSlot(a) ? a.slot : Infinity) - (hasSlot(b) ? b.slot : Infinity) || 0;

/**
 * Trades in [from, to), paged. `complete` is true only when CoinGecko explicitly
 * ended the cursor (meta.next_cursor present and empty) within the page cap and
 * every row for this mint had a valid time and price. `incomplete` says why not.
 */
export async function getTrades(pool, mint, from, to, opts) {
  const seen = new Map();
  let cursor = null;
  let invalid = 0;
  const old = to < Date.now() / 1000 - 3600;
  const done = (incomplete) => ({
    trades: [...seen.values()].sort(byTime),
    complete: !incomplete && invalid === 0,
    invalid,
    incomplete: incomplete ?? (invalid ? "invalid_rows" : null),
  });
  for (let page = 0; page < MAX_TRADE_PAGES; page++) {
    const q = { from, to: to - 1, per_page: 300 };
    if (cursor) q.cursor = cursor;
    const j = await cg(`${ROOT}/pools/${pool}/trades/range`, q, { ttl: old ? 86_400 : 60, ...opts });
    if (!Array.isArray(j?.data)) throw shapeError("trade");
    for (const row of j.data) {
      const tr = mapTrade(row, mint);
      if (!tr) continue;
      if (tr.invalid) {
        invalid += 1;
        continue;
      }
      if (tr.t >= from && tr.t < to) seen.set(row.id ?? `${tr.tx}:${seen.size}`, tr);
    }
    const meta = j.meta;
    if (!meta || typeof meta !== "object" || !("next_cursor" in meta)) return done("no_cursor_metadata");
    cursor = meta.next_cursor;
    if (cursor === null || cursor === "") return done(null);
  }
  return done("page_cap");
}
