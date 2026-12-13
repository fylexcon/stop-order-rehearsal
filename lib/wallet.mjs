// Read-only wallet holdings for "rehearse the tokens you hold".
// Public balances from Solana RPC, USD prices from CoinGecko onchain. No signing, no storage.
import { BASE58, cg, getCandles, poolForMint, UpstreamError } from "./coingecko.mjs";
import { stopLadder } from "./ladder.mjs";
import { rateLimit } from "./ratelimit.mjs";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
export const WSOL = "So11111111111111111111111111111111111111112";
export const TOKEN_PROGRAMS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", // SPL Token
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", // Token-2022
];
export const MAX_MINTS = 30; // one CoinGecko multi-token call
export const WALLET_LIMIT = { limit: 10, windowSec: 600 };

export class WalletError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function rpcCall(method, params, { fetchImpl = fetch, rpc = process.env.SOLANA_RPC_URL || DEFAULT_RPC } = {}) {
  let res;
  try {
    res = await fetchImpl(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new WalletError("Solana RPC did not respond", 504);
  }
  if (!res.ok) throw new WalletError(`Solana RPC returned HTTP ${res.status}`, 502);
  const j = await res.json().catch(() => null);
  if (j?.error?.code === -32010) {
    // Public RPC nodes skip the token index for addresses with very many accounts (pool authorities, exchanges).
    throw new WalletError("This address holds too many token accounts for the public Solana RPC to list. Try a personal wallet.", 422);
  }
  if (!j || j.error) {
    console.error("wallet rpc error", method, j?.error?.code ?? "unparseable", String(j?.error?.message ?? "").slice(0, 160));
    throw new WalletError("Solana RPC could not read this address", 502);
  }
  return j.result;
}

/**
 * Fungible balances held by an address: native SOL (as wrapped SOL) plus SPL and Token-2022 accounts.
 * NFTs (0 decimals) and empty accounts are left out. Amounts of the same mint are summed.
 * @returns {Promise<{ mint: string, amount: number }[]>} largest raw amount first, at most MAX_MINTS
 */
export async function walletBalances(address, opts = {}) {
  if (!BASE58.test(address ?? "")) throw new WalletError("That does not look like a Solana address.");
  const [lamports, ...programs] = await Promise.all([
    rpcCall("getBalance", [address, { commitment: "confirmed" }], opts),
    ...TOKEN_PROGRAMS.map(programId =>
      rpcCall("getTokenAccountsByOwner", [address, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }], opts)),
  ]);
  const totals = new Map();
  const sol = Number(lamports?.value ?? 0) / 1e9;
  if (sol > 0) totals.set(WSOL, sol);
  for (const page of programs) {
    for (const acc of page?.value ?? []) {
      const info = acc?.account?.data?.parsed?.info;
      const amt = info?.tokenAmount;
      if (!info?.mint || !amt || !(amt.decimals > 0)) continue;
      const ui = Number(amt.uiAmountString ?? amt.uiAmount);
      if (!Number.isFinite(ui) || ui <= 0) continue;
      totals.set(info.mint, (totals.get(info.mint) ?? 0) + ui);
    }
  }
  return [...totals].map(([mint, amount]) => ({ mint, amount })).sort((a, b) => b.amount - a.amount).slice(0, MAX_MINTS);
}

/** USD price, symbol and name for up to MAX_MINTS mints in one CoinGecko call. Unknown mints are absent. */
export async function tokenPrices(mints, opts = {}) {
  if (!mints.length) return new Map();
  const j = await cg(`/onchain/networks/solana/tokens/multi/${mints.join(",")}`, {}, { ttl: 300, ...opts });
  if (!Array.isArray(j?.data)) throw new UpstreamError("CoinGecko sent an unexpected token response", 502);
  const out = new Map();
  for (const t of j.data) {
    const a = t?.attributes;
    const price = Number(a?.price_usd);
    if (typeof a?.address !== "string" || !Number.isFinite(price) || price <= 0) continue;
    out.set(a.address, { price, symbol: a.symbol ?? null, name: a.name ?? null });
  }
  return out;
}

/**
 * Holdings with USD value, priced ones first (by value), then unpriced.
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function walletHoldings(address, { ip, fetchImpl, rpc } = {}) {
  const rl = rateLimit(`wallet:${ip || "unknown"}`, WALLET_LIMIT);
  if (!rl.ok) return { status: 429, body: { error: "Too many wallet lookups from this address. Try again in a few minutes." } };
  try {
    const balances = await walletBalances(address, { ...(fetchImpl ? { fetchImpl } : {}), ...(rpc ? { rpc } : {}) });
    let prices = new Map();
    let priceError = null;
    try {
      prices = await tokenPrices(balances.map(b => b.mint), fetchImpl ? { fetchImpl } : {});
    } catch (e) {
      if (!(e instanceof UpstreamError)) throw e;
      priceError = "CoinGecko prices are unavailable right now, so holdings are shown without USD values.";
    }
    const rows = balances.map(b => {
      const p = prices.get(b.mint);
      return { ...b, symbol: p?.symbol ?? null, name: p?.name ?? null, price: p?.price ?? null, usd: p ? p.price * b.amount : null };
    });
    rows.sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
    return { status: 200, body: { address, rows, priceError, fetchedAt: new Date().toISOString() } };
  } catch (e) {
    if (e instanceof WalletError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
}

export const RISK_PCTS = [5, 10, 20];
export const RISK_MAX_TOKENS = 5; // two CoinGecko calls each, both cached

/**
 * For the largest priced holdings: what the last completed 24 hours of 15-minute candles
 * did to stops 5%, 10% and 20% under the window open. Candle facts only; a full replay
 * (first sell, gap, verdict) is one click away. One token failing never hides the others.
 * @returns {Promise<Record<string, {pool:string, poolName:string|null, open:number, last:number, low:number, from:number, to:number, ladder:ReturnType<typeof stopLadder>} | {error:string}>>}
 */
export async function holdingsRisk(rows, { fetchImpl, now = Date.now() / 1000 } = {}) {
  const opts = fetchImpl ? { fetchImpl } : {};
  const to = Math.floor(now / 900) * 900;
  const from = to - 86_400;
  const picks = rows.filter(r => r.usd != null).slice(0, RISK_MAX_TOKENS);
  const out = {};
  await Promise.all(picks.map(async r => {
    try {
      const pool = await poolForMint(r.mint, opts);
      if (!pool) { out[r.mint] = { error: "CoinGecko lists no pool with this token as the base" }; return; }
      const candles = await getCandles(pool.address, r.mint, from, to, 900, opts);
      if (!candles.length) { out[r.mint] = { error: "No trades in the last 24 hours" }; return; }
      const rowsArr = candles.map(c => [c.t, c.o, c.h, c.l, c.c]);
      const open = candles[0].o;
      out[r.mint] = {
        pool: pool.address,
        poolName: pool.name ?? null,
        open,
        last: candles.at(-1).c,
        low: Math.min(...candles.map(c => c.l)),
        from,
        to,
        traded: candles.length, // 15-minute intervals with at least one trade, of 96
        ladder: stopLadder(rowsArr, open, RISK_PCTS),
      };
    } catch (e) {
      out[r.mint] = { error: e instanceof UpstreamError ? e.message : "Could not read candles" };
    }
  }));
  return out;
}
