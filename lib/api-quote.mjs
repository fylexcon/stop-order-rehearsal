import { BASE58 } from "./coingecko.mjs";
import { clientIp, rateLimit } from "./ratelimit.mjs";
import { outputs } from "./quote.mjs";

const MAX_AMOUNT = 2n ** 64n - 1n;
const unavailable = "Jupiter quote unavailable. Try again shortly.";
const noRoute = "Jupiter found no route for this size and token pair.";
const reply = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Divide the decimal amounts as integers so we never round the sale up by a token unit.
function fraction(value) {
  const [digits, exponent = 0] = String(value).split("e");
  const places = (digits.split(".")[1]?.length ?? 0) - Number(exponent);
  return [BigInt(digits.replace(".", "")) * 10n ** BigInt(Math.max(0, -places)), 10n ** BigInt(Math.max(0, places))];
}

export function rawAmount(size, stop, decimals) {
  const [a, b] = fraction(size);
  const [c, d] = fraction(stop);
  return (a * d * 10n ** BigInt(decimals)) / (b * c);
}

function remember(cache, key, value, expires) {
  if (cache.size >= 400) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires });
}

export function createQuoteHandler({ fetchImpl = fetch, now = Date.now } = {}) {
  const cache = new Map();
  return async function handleQuote(request) {
    const params = new URL(request.url).searchParams;
    const mint = params.get("mint");
    const output = params.get("output");
    const stop = Number(params.get("stop"));
    const size = Number(params.get("size"));
    if (!BASE58.test(mint) || !Object.hasOwn(outputs, output) || outputs[output].mint === mint ||
        ![size, stop].every(n => Number.isFinite(n) && n > 0)) {
      return reply({ error: "Choose a different output token and enter a positive size and stop." }, 400);
    }
    if (!rateLimit("quote:" + clientIp(request), { limit: 30, windowSec: 60 }).ok) {
      return reply({ error: "Too many quote requests. Try again in a minute." }, 429);
    }

    const signal = AbortSignal.timeout(6000);
    const get = path => fetchImpl("https://api.jup.ag" + path, { signal, cache: "no-store" });
    try {
      const token = cache.get(mint);
      let decimals = token?.value;
      if (!token || token.expires <= now()) {
        const metadata = await get("/tokens/v2/search?query=" + mint);
        if (!metadata.ok) return reply({ error: unavailable }, 503);
        const tokens = await metadata.json();
        decimals = tokens.find(t => t.id === mint)?.decimals;
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
          return reply({ error: "Jupiter could not confirm the token units. No quote available." }, 422);
        }
        remember(cache, mint, decimals, now() + 3600_000);
      }

      const amount = rawAmount(size, stop, decimals);
      if (amount < 1n || amount > MAX_AMOUNT) return reply({ error: "This size is outside the token’s tradable range." }, 400);
      const target = outputs[output];
      // Omitting taker requests a quote only. Never request or return a transaction.
      const query = new URLSearchParams({ inputMint: mint, outputMint: target.mint, amount: String(amount) }).toString();
      const hit = cache.get(query);
      if (hit && hit.expires > now()) return reply(hit.value);

      const response = await get("/swap/v2/order?" + query);
      const q = await response.json();
      if (response.status === 400 || response.status === 404 || (response.ok && q.routePlan?.length === 0)) {
        return reply({ error: noRoute }, 422);
      }
      if (!response.ok || q.inputMint !== mint || q.outputMint !== target.mint || q.inAmount !== String(amount) ||
          !/^[1-9]\d{0,19}$/.test(q.outAmount) || BigInt(q.outAmount) > MAX_AMOUNT || !Array.isArray(q.routePlan)) {
        return reply({ error: unavailable }, 503);
      }

      const tokens = Number(amount) / 10 ** decimals;
      const labels = q.routePlan.map(step => step.swapInfo?.label).filter(label => typeof label === "string" && label.trim());
      const quote = {
        tokens,
        out: Number(q.outAmount) / 10 ** target.decimals,
        // Use the output valuation for both currencies, even if USDC is off its peg.
        fill: Number.isFinite(q.outUsdValue) && q.outUsdValue > 0 ? q.outUsdValue / tokens : null,
        // Swap V2 priceImpact is already a signed percentage. priceImpactPct is a fraction.
        impact: Number.isFinite(q.priceImpact) ? q.priceImpact : null,
        venues: [...new Set(labels)],
        quotedAt: now(),
      };
      remember(cache, query, quote, quote.quotedAt + 30_000);
      return reply(quote);
    } catch {
      return reply({ error: unavailable }, 503);
    }
  };
}

export const handleQuote = createQuoteHandler();
