// Pure helpers for share links and share cards. No I/O.
import { hasSlot } from "./replay.mjs";

export const SOLANA_BADGE = "Transaction and pool checked on Solana";

/**
 * Query for the URL / share link after a replay. A live run by mint pins the pool it
 * resolved to, so the link can't switch pools later, and carries the normalized start.
 * @param {Record<string, string>} query  what the user asked for
 * @param {{ source?: { kind?: string }, pool?: { address?: string } | null, input?: { start?: number } }} payload
 */
export function shareQuery(query, payload) {
  const out = Object.fromEntries(Object.entries(query).filter(([, v]) => v != null && v !== ""));
  if (out.pool) {
    out.pool = out.pool.trim();
    if (!out.pool) delete out.pool;
  }
  if (payload?.source?.kind === "live" && !out.pool && payload.pool?.address) out.pool = String(payload.pool.address);
  if (!out.demo && payload?.input?.start) out.start = String(payload.input.start);
  return out;
}

/** The RPC checks the transaction and pool, not the trade price or side. */
export function isVerified(body) {
  const p = body?.proof;
  const sell = body?.result?.print;
  return Boolean(sell?.tx && hasSlot(sell) && p?.ok && p.succeeded && p.poolInKeys && p.slot === sell.slot);
}
