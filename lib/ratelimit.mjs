// Tiny in-memory fixed-window rate limiter. Per server instance; good enough to
// stop casual abuse of the CoinGecko budget and the feedback inbox.
const buckets = new Map();

const MAX_BUCKETS = 5000;

export function rateLimit(key, { limit, windowSec, now = Date.now() }) {
  if (buckets.size > MAX_BUCKETS) {
    // Drop windows that have certainly ended (the longest window in use is 1 hour).
    for (const [k, v] of buckets) if (now - v.start >= 3600 * 1000) buckets.delete(k);
    while (buckets.size > MAX_BUCKETS) buckets.delete(buckets.keys().next().value);
  }
  const b = buckets.get(key);
  if (!b || now - b.start >= windowSec * 1000) {
    buckets.set(key, { start: now, count: 1 });
    return { ok: true, remaining: limit - 1 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, retryAfter: Math.ceil((b.start + windowSec * 1000 - now) / 1000) };
  return { ok: true, remaining: limit - b.count };
}

export const bucketCount = () => buckets.size;

export function resetRateLimits() {
  buckets.clear();
}

export function clientIp(request) {
  const h = request.headers;
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}
