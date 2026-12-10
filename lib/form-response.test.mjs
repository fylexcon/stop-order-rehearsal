import { test } from "node:test";
import assert from "node:assert/strict";
import { formResponse } from "./form-response.mjs";

const now = Date.UTC(2026, 11, 10);
const opts = { now, opensSoon: "Email updates open soon.", success: "Your request is pending." };

test("form handles Retry-After seconds and dates, including a non-JSON response", async () => {
  for (const value of ["120", new Date(now + 120_000).toUTCString()]) {
    const res = new Response("Too many requests", { status: 429, headers: { "retry-after": value } });
    assert.deepEqual(await formResponse(res, opts), { kind: "err", text: "Too many submissions. Try again in 2 min.", retryAt: now + 120_000 });
  }
});

test("form keeps opens-soon copy on a 503 and handles non-JSON errors", async () => {
  assert.deepEqual(await formResponse(new Response("unavailable", { status: 503 }), opts), { kind: "closed", text: opts.opensSoon });
  assert.deepEqual(await formResponse(new Response("bad gateway", { status: 502 }), opts), { kind: "err", text: "Something went wrong. Please try again." });
  assert.deepEqual(await formResponse(Response.json({ error: "Enter one valid email address." }, { status: 400 }), opts), { kind: "err", text: "Enter one valid email address." });
  assert.deepEqual(await formResponse(new Response(null, { status: 204 }), opts), { kind: "ok", text: opts.success });
});
