import { test } from "node:test";
import assert from "node:assert/strict";
import { walletBalances, walletHoldings, WSOL, MAX_MINTS } from "./wallet.mjs";
import { clearCache } from "./coingecko.mjs";
import { resetRateLimits } from "./ratelimit.mjs";

const ADDR = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const acc = (mint, ui, decimals = 6) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmountString: String(ui), decimals } } } } } });
const MINT_A = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const MINT_B = "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump";
const NFT = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

function rpcFetch({ lamports = 2_500_000_000, spl = [], t22 = [], prices = null } = {}) {
  return async (url, init) => {
    if (String(url).includes("coingecko")) {
      if (!prices) return new Response("no", { status: 500 });
      return Response.json({ data: prices.map(([address, price_usd, symbol]) => ({ attributes: { address, price_usd: String(price_usd), symbol, name: symbol } })) });
    }
    const { method, params } = JSON.parse(init.body);
    if (method === "getBalance") return Response.json({ result: { value: lamports } });
    const program = params[1].programId;
    return Response.json({ result: { value: program.startsWith("Tokenz") ? t22 : spl } });
  };
}

test("balances include native SOL as wrapped SOL, sum duplicate mints and drop NFTs and empty accounts", async () => {
  const fetchImpl = rpcFetch({ spl: [acc(MINT_A, 10), acc(MINT_A, 5), acc(NFT, 1, 0), acc(MINT_B, 0)], t22: [acc(MINT_B, 3)] });
  const rows = await walletBalances(ADDR, { fetchImpl, rpc: "http://rpc.test" });
  assert.deepEqual(rows, [{ mint: MINT_A, amount: 15 }, { mint: MINT_B, amount: 3 }, { mint: WSOL, amount: 2.5 }]);
});

test("balances are capped at one CoinGecko multi-token call", async () => {
  const many = Array.from({ length: MAX_MINTS + 5 }, (_, i) => acc(`${MINT_A.slice(0, 38)}mint${String(i).padStart(2, "a")}`, i + 1));
  const rows = await walletBalances(ADDR, { fetchImpl: rpcFetch({ spl: many }), rpc: "http://rpc.test" });
  assert.equal(rows.length, MAX_MINTS);
});

test("an invalid address is rejected before any RPC call", async () => {
  resetRateLimits();
  const out = await walletHoldings("not-an-address", { ip: "t1", fetchImpl: () => assert.fail("no fetch") });
  assert.equal(out.status, 400);
});

test("holdings are priced by CoinGecko and sorted by USD value, unpriced last", async () => {
  resetRateLimits(); clearCache();
  process.env.COINGECKO_API_KEY = "test";
  const fetchImpl = rpcFetch({ spl: [acc(MINT_A, 10), acc(MINT_B, 1000)], prices: [[MINT_A, 2, "aaa"], [WSOL, 100, "sol"]] });
  const out = await walletHoldings(ADDR, { ip: "t2", fetchImpl, rpc: "http://rpc.test" });
  assert.equal(out.status, 200);
  assert.deepEqual(out.body.rows.map(r => [r.mint, r.usd]), [[WSOL, 250], [MINT_A, 20], [MINT_B, null]]);
  assert.equal(out.body.priceError, null);
});

test("a CoinGecko failure still lists balances, without values", async () => {
  resetRateLimits(); clearCache();
  process.env.COINGECKO_API_KEY = "test";
  const out = await walletHoldings(ADDR, { ip: "t3", fetchImpl: rpcFetch({ spl: [acc(MINT_A, 1)] }), rpc: "http://rpc.test" });
  assert.equal(out.status, 200);
  assert.ok(out.body.priceError);
  assert.ok(out.body.rows.every(r => r.usd === null));
});

test("wallet lookups are rate limited per IP", async () => {
  resetRateLimits(); clearCache();
  process.env.COINGECKO_API_KEY = "test";
  const fetchImpl = rpcFetch({ prices: [] });
  let last;
  for (let i = 0; i < 11; i++) last = await walletHoldings(ADDR, { ip: "same", fetchImpl, rpc: "http://rpc.test" });
  assert.equal(last.status, 429);
});

test("an address the public RPC will not index gets a plain explanation", async () => {
  resetRateLimits();
  const fetchImpl = async () => Response.json({ error: { code: -32010, message: "excluded from account secondary indexes" } });
  const out = await walletHoldings(ADDR, { ip: "t4", fetchImpl, rpc: "http://rpc.test" });
  assert.equal(out.status, 422);
  assert.match(out.body.error, /too many token accounts/);
});

test("token program ids decode to 32-byte public keys", async () => {
  const { TOKEN_PROGRAMS } = await import("./wallet.mjs");
  const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  for (const id of TOKEN_PROGRAMS) {
    let n = 0n;
    for (const c of id) n = n * 58n + BigInt(A.indexOf(c));
    let bytes = 0;
    while (n > 0n) { n >>= 8n; bytes++; }
    assert.equal(bytes, 32, id);
  }
});
