import { createHmac, randomBytes } from "node:crypto";
import { clientIp, rateLimit } from "./ratelimit.mjs";

const LOCAL_SECRET = randomBytes(32);
const IP_LIMIT = 5;
const HOUR = 3600;
const DAY = 86400;
const KEY_PREFIX = "{stop-rehearsal:forms}";
let dailyFeedback = { day: null, count: 0 };

// Check both limits and reserve a submission atomically. Concurrent requests cannot
// spend the same remaining slot. Each fixed-window key expires at its next boundary.
const RESERVE = `
for i, key in ipairs(KEYS) do
  local count = tonumber(redis.call('GET', key) or '0')
  if count >= tonumber(ARGV[2 * i - 1]) then
    return tonumber(ARGV[2 * i])
  end
end
for i, key in ipairs(KEYS) do
  if redis.call('INCR', key) == 1 then
    redis.call('EXPIRE', key, tonumber(ARGV[2 * i]))
  end
end
return 0`;

function redisConfig(env) {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  }
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) {
    return { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
  }
  return null;
}

export async function limitForm(request, endpoint, { env, fetchImpl, now = Date.now() }) {
  const redis = redisConfig(env);
  const secret = env.FORM_RATE_LIMIT_SECRET || redis?.token || LOCAL_SECRET;
  const ip = createHmac("sha256", secret).update(clientIp(request)).digest("hex");
  const key = `${KEY_PREFIX}:${endpoint}:${ip}`;
  const seconds = Math.floor(now / 1000);
  const day = Math.floor(seconds / DAY);
  const untilDay = DAY - seconds % DAY;
  const configuredCap = Number(env.FEEDBACK_DAILY_LIMIT);
  const dailyLimit = Number.isSafeInteger(configuredCap) && configuredCap > 0 ? configuredCap : 50;
  const feedback = endpoint === "feedback";

  if (!redis) {
    const ipLimit = rateLimit(key, { limit: IP_LIMIT, windowSec: HOUR, now });
    if (!ipLimit.ok || !feedback) return ipLimit;
    if (dailyFeedback.day !== day) dailyFeedback = { day, count: 0 };
    if (dailyFeedback.count >= dailyLimit) return { ok: false, retryAfter: untilDay };
    dailyFeedback.count += 1;
    return { ok: true };
  }

  const keys = [`${key}:${Math.floor(seconds / HOUR)}`];
  const args = [IP_LIMIT, HOUR - seconds % HOUR];
  if (feedback) {
    keys.push(`${KEY_PREFIX}:feedback:day:${day}`);
    args.push(dailyLimit, untilDay);
  }
  const response = await fetchImpl(redis.url, {
    method: "POST",
    headers: { authorization: `Bearer ${redis.token}`, "content-type": "application/json" },
    body: JSON.stringify(["EVAL", RESERVE, keys.length, ...keys, ...args]),
    signal: AbortSignal.timeout(3000),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Rate limit service unavailable");
  const { result } = await response.json();
  if (!Number.isSafeInteger(result) || result < 0) throw new Error("Invalid rate limit response");
  return result === 0 ? { ok: true } : { ok: false, retryAfter: result };
}
