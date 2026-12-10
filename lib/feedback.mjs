// Feedback and email sign-up via Resend. Server-only. Keys come from env at call time.
import { limitForm } from "./form-limit.mjs";

const RESEND = "https://api.resend.com";
const DEFAULT_FROM = "Stop-order Rehearsal <onboarding@resend.dev>";
const MAX_BODY_BYTES = 8192;
const LOCAL_PART = /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/i;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function mailbox(value) {
  if (typeof value !== "string" || /\p{Cc}/u.test(value)) return null;
  const email = value.trim();
  if (email.length > 254) return null;
  const parts = email.split("@");
  if (parts.length !== 2 || parts[0].length > 64 || !LOCAL_PART.test(parts[0])) return null;
  const labels = parts[1].split(".");
  if (labels.length < 2 || !labels.every((label) => DOMAIN_LABEL.test(label))) return null;
  return /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i.test(labels.at(-1)) ? email : null;
}

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

export function feedbackEnabled(env = process.env) {
  return Boolean(env.RESEND_API_KEY && mailbox(env.FEEDBACK_TO_EMAIL));
}
export function subscribeEnabled(env = process.env) {
  return Boolean(env.RESEND_API_KEY && env.RESEND_AUDIENCE_ID);
}

function sameOrigin(request, env) {
  const url = new URL(request.url);
  // Next can use an internal hostname in Request.url. Host is the public authority.
  const onVercel = env.VERCEL === "1";
  const host = (onVercel ? request.headers.get("x-forwarded-host") : null) ?? request.headers.get("host") ?? url.host;
  const protocol = (onVercel && request.headers.get("x-forwarded-proto") === "https") ? "https:" : url.protocol;
  const sentOrigin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  try {
    if (!/^[a-z0-9.:[\]-]+$/i.test(host)) return false;
    const origin = new URL(`${protocol}//${host}`).origin;
    if (sentOrigin !== null && sentOrigin !== origin) return false;
    if (referer !== null && new URL(referer).origin !== origin) return false;
    if (sentOrigin === origin) return true;
  } catch {
    return false;
  }
  if (request.method !== "GET") return false;
  const site = request.headers.get("sec-fetch-site");
  return referer !== null || site === "same-origin" ||
    ((site === "same-site" || site === "none") && request.headers.get("sec-fetch-mode") === "navigate");
}

const originError = () => json(403, { error: "Open this form from Stop Rehearsal." });

export function formStatus(request, enabled, env = process.env) {
  return sameOrigin(request, env) ? json(200, { enabled }) : originError();
}

async function readBody(request, env) {
  if (!sameOrigin(request, env)) return { error: originError() };
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return { error: json(415, { error: "Send JSON." }) };
  const tooLarge = () => ({ error: json(413, { error: "Request is too large." }) });
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return tooLarge();

  const reader = request.body?.getReader();
  const invalid = () => ({ error: json(400, { error: "Invalid JSON request." }) });
  if (!reader) return invalid();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    return { body: JSON.parse(text + decoder.decode()) };
  } catch {
    void reader.cancel().catch(() => {});
    return invalid();
  } finally {
    reader.releaseLock();
  }
}

async function limitResponse(request, endpoint, options) {
  try {
    const limit = await limitForm(request, endpoint, options);
    if (limit.ok) return null;
    return json(429, { error: "Too many submissions. Try again later." }, { "retry-after": String(limit.retryAfter) });
  } catch {
    return json(503, { error: "Submissions are temporarily unavailable." });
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
  const email = b.email == null || b.email === "" ? null : mailbox(b.email);
  if (b.email != null && b.email !== "" && !email) return { error: "Enter one valid email address." };
  const page = typeof b.page === "string" ? b.page.slice(0, 200) : "";
  return { value: { rating, message, email, page } };
}

export async function handleFeedback(request, { env = process.env, fetchImpl = fetch, now } = {}) {
  const { body: b, error } = await readBody(request, env);
  if (error) return error;
  if (!feedbackEnabled(env)) return json(503, { error: "Feedback opens soon.", disabled: true });
  if (b && typeof b.website === "string" && b.website.length > 0) return json(200, { ok: true }); // honeypot: pretend success
  const v = validateFeedback(b);
  if (v.error) return json(400, { error: v.error });
  const limited = await limitResponse(request, "feedback", { env, fetchImpl, now });
  if (limited) return limited;

  const { rating, message, email, page } = v.value;
  const payload = {
    from: env.FEEDBACK_FROM_EMAIL || DEFAULT_FROM,
    to: [mailbox(env.FEEDBACK_TO_EMAIL)],
    subject: `Stop Rehearsal feedback: ${rating}/5`.replace(/\p{Cc}/gu, ""),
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

export async function handleSubscribe(request, { env = process.env, fetchImpl = fetch, now } = {}) {
  const { body: b, error } = await readBody(request, env);
  if (error) return error;
  if (!subscribeEnabled(env)) return json(503, { error: "Sign-up opens soon.", disabled: true });
  if (b && typeof b.website === "string" && b.website.length > 0) return json(200, { ok: true });
  const email = mailbox(b?.email);
  if (!email) return json(400, { error: "Enter one valid email address." });
  if (b?.consent !== true) return json(400, { error: "Please tick the consent box." });
  const limited = await limitResponse(request, "subscribe", { env, fetchImpl, now });
  if (limited) return limited;
  try {
    const res = await fetchImpl(`${RESEND}/audiences/${encodeURIComponent(env.RESEND_AUDIENCE_ID)}/contacts`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ email, unsubscribed: true }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return json(502, { error: "Couldn't sign you up right now. Please try again later." });
    return json(200, { ok: true });
  } catch {
    return json(502, { error: "Couldn't sign you up right now. Please try again later." });
  }
}
