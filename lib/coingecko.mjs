// Server-only CoinGecko onchain client. Never import this from client components.
// The API key is read from process.env at call time and is only sent to CoinGecko.

const BASE = "https://pro-api.coingecko.com/api/v3";
const ROOT = "/onchain/networks/solana";
const TIMEOUT_MS = 12_000;
const MAX_TRADE_PAGES = 3;

const cache = new Map(); // url -> { at, ttl, data }
export const stats = { requests: 0, cacheHits: 0, errors: 0 };

export class UpstreamError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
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
  const data = await res.json();
  cache.set(url, { at: Date.now(), ttl, data });
  return data;
}

export function clearCache() {
  cache.clear();
}

const num = (x) => {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
const idMint = (rel) => String(rel?.data?.id ?? "").replace(/^solana_/, "");

function poolInfo(p) {
  const a = p.attributes ?? {};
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

/** The highest-reserve Solana pool where the mint is the base token. */
/** CoinGecko answers 404 for addresses it does not know: treat that as "not found". */
async function orNull(p) {
  try {
    return await p;
  } catch (e) {
    if (e instanceof UpstreamError && e.status === 404) return null;
    throw e;
  }
}

export async function poolForMint(mint, opts) {
  const j = await orNull(cg(`${ROOT}/tokens/${mint}/pools`, { page: 1 }, { ttl: 3600, ...opts }));
  if (!j) return null;
  const pools = (j.data ?? []).map(poolInfo).filter((p) => p.baseMint === mint);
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
 * @returns {{ t:number,o:number,h:number,l:number,c:number,v:number }[]} ascending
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
  const list = j?.data?.attributes?.ohlcv_list ?? [];
  return list
    .map(([t, o, h, l, c, v]) => ({ t, o: num(o), h: num(h), l: num(l), c: num(c), v: num(v) }))
    .filter((x) => x.t >= from && x.t < to && [x.o, x.h, x.l, x.c].every((n) => n !== null))
    .sort((a, b) => a.t - b.t);
}

/** Map one CoinGecko trade row to the side of `mint`. Returns null for other pairs. */
export function mapTrade(row, mint) {
  const a = row?.attributes ?? {};
  const t = Math.floor(Date.parse(a.block_timestamp) / 1000);
  if (!Number.isFinite(t)) return null;
  let side, price;
  if (a.from_token_address === mint) {
    side = "sell";
    price = num(a.price_from_in_usd);
  } else if (a.to_token_address === mint) {
    side = "buy";
    price = num(a.price_to_in_usd);
  } else return null;
  return { t, side, price, usd: num(a.volume_in_usd), tx: a.tx_hash, wallet: a.tx_from_address ?? null };
}

/** Trades in [from, to), paged. `complete` is false if the page cap was hit. */
export async function getTrades(pool, mint, from, to, opts) {
  const seen = new Map();
  let cursor = null;
  const old = to < Date.now() / 1000 - 3600;
  for (let page = 0; page < MAX_TRADE_PAGES; page++) {
    const q = { from, to: to - 1, per_page: 300 };
    if (cursor) q.cursor = cursor;
    const j = await cg(`${ROOT}/pools/${pool}/trades/range`, q, { ttl: old ? 86_400 : 60, ...opts });
    for (const row of j.data ?? []) {
      const tr = mapTrade(row, mint);
      if (tr && tr.t >= from && tr.t < to) seen.set(row.id, tr);
    }
    cursor = j?.meta?.next_cursor ?? null;
    if (!cursor) return { trades: [...seen.values()].sort((a, b) => a.t - b.t), complete: true };
  }
  return { trades: [...seen.values()].sort((a, b) => a.t - b.t), complete: false };
}
