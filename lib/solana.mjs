// Server-side Solana RPC reads. Read-only: no signing, no custody.

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

/**
 * Check that a trade transaction exists, succeeded, and touched the pool account.
 * @returns {Promise<{ok:boolean, slot?:number, blockTime?:number, succeeded?:boolean, poolInKeys?:boolean, error?:string}>}
 */
export async function verifyTx(signature, pool, { fetchImpl = fetch, rpc = process.env.SOLANA_RPC_URL || DEFAULT_RPC } = {}) {
  const body = {
    jsonrpc: "2.0",
    id: 1,
    method: "getTransaction",
    params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }],
  };
  try {
    const res = await fetchImpl(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, error: `RPC HTTP ${res.status}` };
    const j = await res.json();
    if (j.error) return { ok: false, error: `RPC ${j.error.code ?? "error"}` };
    const r = j.result;
    if (!r) return { ok: false, error: "transaction not found" };
    const keys = (r.transaction?.message?.accountKeys ?? []).map((k) => (typeof k === "string" ? k : k.pubkey));
    return {
      ok: true,
      slot: r.slot,
      blockTime: r.blockTime ?? null,
      succeeded: r.meta?.err === null,
      poolInKeys: keys.includes(pool),
    };
  } catch {
    return { ok: false, error: "RPC did not respond" };
  }
}

export const solscanTx = (sig) => `https://solscan.io/tx/${sig}`;
