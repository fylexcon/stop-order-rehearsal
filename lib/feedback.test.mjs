import { test } from "node:test";
import assert from "node:assert/strict";
import { handleFeedback, handleSubscribe, validateFeedback } from "./feedback.mjs";
import { resetRateLimits } from "./ratelimit.mjs";

const ENV = { RESEND_API_KEY: "re_test", FEEDBACK_TO_EMAIL: "owner@example.com", RESEND_AUDIENCE_ID: "aud_1" };
const ORIGIN = "https://stop.example";
const post = (body, ip = "5.5.5.5") => new Request(`${ORIGIN}/api/feedback`, {
  method: "POST",
  headers: { "x-forwarded-for": ip, "content-type": "application/json", origin: ORIGIN },
  body: JSON.stringify(body),
});

function mockResend(calls, status = 200) {
  return async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: status < 300, status, json: async () => ({ id: "x" }) };
  };
}

test("validateFeedback checks rating, message and email", () => {
  assert.ok(validateFeedback({ rating: 5, message: "Great tool" }).value);
  assert.match(validateFeedback({ rating: 0, message: "hey" }).error, /rating/);
  assert.match(validateFeedback({ rating: 3, message: "" }).error, /message/);
  assert.match(validateFeedback({ rating: 3, message: "x".repeat(2001) }).error, /2,000/);
  assert.match(validateFeedback({ rating: 3, message: "ok then", email: "nope" }).error, /email/);
  assert.match(validateFeedback(null).error, /Invalid/);
});

test("feedback is 'opens soon' when env is missing, and never calls Resend", async () => {
  const calls = [];
  const res = await handleFeedback(post({ rating: 5, message: "hi there" }), { env: {}, fetchImpl: mockResend(calls) });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).disabled, true);
  assert.equal(calls.length, 0);
});

test("feedback sends one email with the default sender and reply-to", async () => {
  resetRateLimits();
  const calls = [];
  const res = await handleFeedback(post({ rating: 4, message: "Useful replay", email: "a@b.co", page: "/app" }), { env: ENV, fetchImpl: mockResend(calls) });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].init.headers.authorization, "Bearer re_test");
  assert.equal(calls[0].body.from, "Stop-order Rehearsal <onboarding@resend.dev>");
  assert.deepEqual(calls[0].body.to, ["owner@example.com"]);
  assert.equal(calls[0].body.reply_to, "a@b.co");
  assert.match(calls[0].body.text, /Useful replay/);
});

test("feedback honeypot pretends success and sends nothing", async () => {
  resetRateLimits();
  const calls = [];
  const res = await handleFeedback(post({ rating: 5, message: "spam spam", website: "http://spam" }), { env: ENV, fetchImpl: mockResend(calls) });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test("feedback is rate limited and reports upstream errors politely", async () => {
  resetRateLimits();
  const calls = [];
  let res;
  for (let i = 0; i < 6; i++) res = await handleFeedback(post({ rating: 3, message: "again" }, "7.7.7.7"), { env: ENV, fetchImpl: mockResend(calls) });
  assert.equal(res.status, 429);
  resetRateLimits();
  const bad = await handleFeedback(post({ rating: 3, message: "again" }), { env: ENV, fetchImpl: mockResend([], 500) });
  assert.equal(bad.status, 502);
  const invalid = await handleFeedback(new Request(ORIGIN, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: "{not json" }), { env: ENV, fetchImpl: mockResend([]) });
  assert.equal(invalid.status, 400);
});

test("subscribe needs a valid email and consent, then adds one contact", async () => {
  resetRateLimits();
  const calls = [];
  assert.equal((await handleSubscribe(post({ email: "bad" }), { env: ENV, fetchImpl: mockResend(calls) })).status, 400);
  assert.equal((await handleSubscribe(post({ email: "a@b.co" }), { env: ENV, fetchImpl: mockResend(calls) })).status, 400);
  const ok = await handleSubscribe(post({ email: "a@b.co", consent: true }), { env: ENV, fetchImpl: mockResend(calls) });
  assert.equal(ok.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/audiences/aud_1/contacts");
  assert.deepEqual(calls[0].body, { email: "a@b.co", unsubscribed: true });
});

test("subscribe is 'opens soon' without an audience id, and the honeypot sends nothing", async () => {
  resetRateLimits();
  const calls = [];
  const off = await handleSubscribe(post({ email: "a@b.co", consent: true }), { env: { RESEND_API_KEY: "k" }, fetchImpl: mockResend(calls) });
  assert.equal(off.status, 503);
  const hp = await handleSubscribe(post({ email: "a@b.co", consent: true, website: "x" }), { env: ENV, fetchImpl: mockResend(calls) });
  assert.equal(hp.status, 200);
  assert.equal(calls.length, 0);
});

test("both forms require an exact Origin, a same-origin Referer if present, and a JSON content type", async () => {
  for (const handle of [handleFeedback, handleSubscribe]) {
    const body = { rating: 5, message: "hello", email: "a@example.com", consent: true, website: "bot" };
    const cases = [
      [{ origin: null, referer: `${ORIGIN}/app`, "sec-fetch-site": "same-origin" }, 403],
      [{ origin: "https://other.example", referer: `${ORIGIN}/app` }, 403],
      [{ origin: "null" }, 403],
      [{ referer: `${ORIGIN}.other.example/` }, 403],
      [{ referer: "invalid" }, 403],
      [{ "content-type": "text/plain; charset=utf-8" }, 415],
      [{ "content-type": null }, 415],
      [{ referer: `${ORIGIN}/app`, "content-type": "application/json; charset=utf-8" }, 200],
    ];
    const calls = [];
    for (const [headers, status] of cases) {
      const request = post(body);
      for (const [name, value] of Object.entries(headers)) {
        if (value === null) request.headers.delete(name);
        else request.headers.set(name, value);
      }
      assert.equal((await handle(request, { env: ENV, fetchImpl: mockResend(calls) })).status, status);
    }
    assert.equal(calls.length, 0);
  }
});

test("an oversized body is cut off by actual bytes before JSON parsing", async () => {
  let canceled = false;
  const chunk = new TextEncoder().encode("é".repeat(3000));
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(chunk); },
    cancel() { canceled = true; },
  });
  const request = new Request(ORIGIN, {
    method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" },
    body: stream, duplex: "half",
  });
  const calls = [];
  assert.equal((await handleFeedback(request, { env: ENV, fetchImpl: mockResend(calls) })).status, 413);
  assert.equal(canceled, true);
  assert.equal(calls.length, 0);
  const declared = post({});
  declared.headers.set("content-length", "8193");
  assert.equal((await handleSubscribe(declared, { env: ENV, fetchImpl: mockResend(calls) })).status, 413);
});

test("both forms accept one mailbox and reject address lists, display names, and controls", async () => {
  resetRateLimits();
  const calls = [];
  const opts = { env: ENV, fetchImpl: mockResend(calls) };
  for (const email of ["a,b@example.com", "a;b@example.com", "a@example.com,b@else.co", "a@example.com; b@else.co", "A <a@example.com>", "a@example.com\r\n", ["a@example.com"]]) {
    assert.equal((await handleFeedback(post({ rating: 5, message: "hello", email }), opts)).status, 400);
    assert.equal((await handleSubscribe(post({ email, consent: true }), opts)).status, 400);
  }
  assert.equal(calls.length, 0);
  const safe = await handleFeedback(post({ rating: "5\r\n", message: "hello\nworld", email: "a.b+tag@example.com", page: "/app\r\ncc: a@example.com" }), opts);
  assert.equal(safe.status, 200);
  assert.equal(calls[0].body.subject, "Stop Rehearsal feedback: 5/5");
  assert.equal(calls[0].body.reply_to, "a.b+tag@example.com");
});

test("Redis keys hash the address, separate endpoints and enforce a shared UTC feedback cap", async () => {
  const counters = new Map();
  const resend = [];
  const now = Date.UTC(2026, 11, 10, 23, 59, 22);
  const env = { ...ENV, UPSTASH_REDIS_REST_URL: "https://redis.example", UPSTASH_REDIS_REST_TOKEN: "token", FORM_RATE_LIMIT_SECRET: "test-secret", FEEDBACK_DAILY_LIMIT: "2" };
  const fetchImpl = async (url, init) => {
    if (url.startsWith("https://api.resend.com/")) return mockResend(resend)(url, init);
    assert.equal(url, "https://redis.example");
    assert.equal(init.headers.authorization, "Bearer token");
    const [command, script, count, ...values] = JSON.parse(init.body);
    assert.equal(command, "EVAL");
    assert.match(script, /INCR/);
    assert.match(script, /EXPIRE/);
    assert.match(values[0], /:(?:feedback|subscribe):[a-f0-9]{64}:\d+$/);
    const keys = values.slice(0, count);
    const args = values.slice(count);
    for (const [i, key] of keys.entries()) {
      if ((counters.get(key) ?? 0) >= args[2 * i]) return Response.json({ result: args[2 * i + 1] });
    }
    for (const key of keys) counters.set(key, (counters.get(key) ?? 0) + 1);
    return Response.json({ result: 0 });
  };
  const opts = { env, fetchImpl, now };
  const feedback = { rating: 5, message: "hello" };
  assert.equal((await handleFeedback(post(feedback, "192.0.2.1"), opts)).status, 200);
  assert.equal((await handleFeedback(post(feedback, "192.0.2.2"), opts)).status, 200);
  const denied = await handleFeedback(post(feedback, "192.0.2.3"), opts);
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("retry-after"), "38");
  const signup = { email: "a@example.com", consent: true };
  for (let i = 0; i < 5; i++) assert.equal((await handleSubscribe(post(signup, "192.0.2.1"), opts)).status, 200);
  assert.equal((await handleSubscribe(post(signup, "192.0.2.1"), opts)).status, 429);
  assert.equal(resend.length, 7);
  assert.equal((await handleFeedback(post(feedback, "192.0.2.3"), { ...opts, now: now + 38_000 })).status, 200);
});

test("KV credentials work and a configured rate-limit service failure stays closed", async () => {
  const env = { ...ENV, KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "kv-test" };
  const calls = [];
  const response = await handleFeedback(post({ rating: 5, message: "hello" }), { env, fetchImpl: mockResend(calls, 503) });
  assert.equal(response.status, 503);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://kv.example");
  assert.equal(calls[0].init.headers.authorization, "Bearer kv-test");
});

test("without Redis the local cap is 50 feedback submissions per UTC day across IPs", async () => {
  resetRateLimits();
  const calls = [];
  const now = Date.UTC(2026, 11, 9, 23, 59, 50);
  const opts = { env: ENV, fetchImpl: mockResend(calls), now };
  const body = { rating: 5, message: "hello" };
  for (let i = 0; i < 50; i++) assert.equal((await handleFeedback(post(body, `192.0.2.${i + 1}`), opts)).status, 200);
  const denied = await handleFeedback(post(body, "192.0.2.100"), opts);
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("retry-after"), "10");
  assert.equal(calls.length, 50);
  assert.equal((await handleFeedback(post(body, "192.0.2.100"), { ...opts, now: now + 10_000 })).status, 200);
});
