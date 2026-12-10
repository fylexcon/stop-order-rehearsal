// Feedback and email sign-up via Resend. Server-only. Keys come from env at call time.
import { rateLimit, clientIp } from "./ratelimit.mjs";

const RESEND = "https://api.resend.com";
const DEFAULT_FROM = "Stop-order Rehearsal <onboarding@resend.dev>";
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[A-Za-z]{2,24}$/;

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

export function feedbackEnabled(env = process.env) {
  return Boolean(env.RESEND_API_KEY && env.FEEDBACK_TO_EMAIL);
}
export function subscribeEnabled(env = process.env) {
  return Boolean(env.RESEND_API_KEY && env.RESEND_AUDIENCE_ID);
}

async function readBody(request) {
  try {
    const text = await request.text();
    if (text.length > 10_000) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Validate a feedback body. Returns { value } or { error }. */
export function validateFeedback(b) {
  if (!b || typeof b !== "object") return { error: "Invalid request." };
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Pick a rating from 1 to 5." };
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (message.length < 3) return { error: "Write a short message." };
  if (message.length > 2000) return { error: "Keep the message under 2,000 characters." };
  const email = typeof b.email === "string" ? b.email.trim() : "";
  if (email && !EMAIL.test(email)) return { error: "That email doesn't look right." };
  const page = typeof b.page === "string" ? b.page.slice(0, 200) : "";
  return { value: { rating, message, email: email || null, page } };
}

export async function handleFeedback(request, { env = process.env, fetchImpl = fetch } = {}) {
  if (!feedbackEnabled(env)) return json(503, { error: "Feedback opens soon.", disabled: true });
  const b = await readBody(request);
  if (b && typeof b.website === "string" && b.website.length > 0) return json(200, { ok: true }); // honeypot: pretend success
  const v = validateFeedback(b);
  if (v.error) return json(400, { error: v.error });
  const rl = rateLimit(`feedback:${clientIp(request)}`, { limit: 5, windowSec: 3600 });
  if (!rl.ok) return json(429, { error: "Too many messages. Try again later." }, { "retry-after": String(rl.retryAfter) });

  const { rating, message, email, page } = v.value;
  const payload = {
    from: env.FEEDBACK_FROM_EMAIL || DEFAULT_FROM,
    to: [env.FEEDBACK_TO_EMAIL],
    subject: `Stop Rehearsal feedback: ${rating}/5`,
    text: `Rating: ${rating}/5\nPage: ${page || "-"}\nReply-to: ${email || "-"}\n\n${message}`,
    ...(email ? { reply_to: email } : {}),
  };
  try {
    const res = await fetchImpl(`${RESEND}/emails`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return json(502, { error: "Couldn't send right now. Please try again later." });
    return json(200, { ok: true });
  } catch {
    return json(502, { error: "Couldn't send right now. Please try again later." });
  }
}

export async function handleSubscribe(request, { env = process.env, fetchImpl = fetch } = {}) {
  if (!subscribeEnabled(env)) return json(503, { error: "Sign-up opens soon.", disabled: true });
  const b = await readBody(request);
  if (b && typeof b.website === "string" && b.website.length > 0) return json(200, { ok: true });
  const email = typeof b?.email === "string" ? b.email.trim() : "";
  if (!EMAIL.test(email)) return json(400, { error: "Enter a valid email." });
  if (b?.consent !== true) return json(400, { error: "Please tick the consent box." });
  const rl = rateLimit(`subscribe:${clientIp(request)}`, { limit: 5, windowSec: 3600 });
  if (!rl.ok) return json(429, { error: "Too many sign-ups. Try again later." }, { "retry-after": String(rl.retryAfter) });
  try {
    const res = await fetchImpl(`${RESEND}/audiences/${encodeURIComponent(env.RESEND_AUDIENCE_ID)}/contacts`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ email, unsubscribed: false }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return json(502, { error: "Couldn't sign you up right now. Please try again later." });
    return json(200, { ok: true });
  } catch {
    return json(502, { error: "Couldn't sign you up right now. Please try again later." });
  }
}
