// Tiny in-memory fixed-window rate limiter. Per server instance; good enough to
// stop casual abuse of the CoinGecko budget and the feedback inbox.
const buckets = new Map();

export function rateLimit(key, { limit, windowSec, now = Date.now() }) {
  const b = buckets.get(key);
  if (!b || now - b.start >= windowSec * 1000) {
    buckets.set(key, { start: now, count: 1 });
    return { ok: true, remaining: limit - 1 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, retryAfter: Math.ceil((b.start + windowSec * 1000 - now) / 1000) };
  return { ok: true, remaining: limit - b.count };
}

export function resetRateLimits() {
  buckets.clear();
}

export function clientIp(request) {
  const h = request.headers;
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}
