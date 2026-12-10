import { test } from "node:test";
import assert from "node:assert/strict";
import { handleFeedback, handleSubscribe, validateFeedback } from "./feedback.mjs";
import { resetRateLimits } from "./ratelimit.mjs";

const ENV = { RESEND_API_KEY: "re_test", FEEDBACK_TO_EMAIL: "owner@example.com", RESEND_AUDIENCE_ID: "aud_1" };
const post = (body, ip = "5.5.5.5") =>
  new Request("http://x/api/feedback", { method: "POST", headers: { "x-forwarded-for": ip, "content-type": "application/json" }, body: JSON.stringify(body) });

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
  const invalid = await handleFeedback(new Request("http://x", { method: "POST", body: "{not json" }), { env: ENV, fetchImpl: mockResend([]) });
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
  assert.deepEqual(calls[0].body, { email: "a@b.co", unsubscribed: false });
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
