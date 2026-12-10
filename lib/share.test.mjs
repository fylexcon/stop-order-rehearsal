import { test } from "node:test";
import assert from "node:assert/strict";
import { shareQuery, isVerified } from "./share.mjs";

test("a live mint-only replay pins the resolved pool and the normalized start in the share link", () => {
  const q = { mint: "M", stopPct: "2", start: "1796661300", hours: "24" };
  const live = { source: { kind: "live" }, pool: { address: "P" }, input: { start: 1796661900 } };
  assert.deepEqual(shareQuery(q, live), { mint: "M", stopPct: "2", start: "1796661900", hours: "24", pool: "P" });
  // A pool the user chose is kept, demos are left alone.
  assert.equal(shareQuery({ ...q, pool: "Mine" }, live).pool, "Mine");
  assert.equal(shareQuery({ ...q, pool: " Mine " }, live).pool, "Mine");
  assert.equal(shareQuery({ ...q, pool: " \t " }, live).pool, "P");
  assert.deepEqual(shareQuery({ demo: "d", stop: "1" }, { source: { kind: "replay" }, pool: { address: "P" }, input: { start: 5 } }), { demo: "d", stop: "1" });
});

test("the share card only claims Solana verification when RPC confirmed the sell in this pool", () => {
  const body = (proof) => ({ result: { print: { tx: "t" } }, proof });
  assert.equal(isVerified(body({ ok: true, succeeded: true, poolInKeys: true })), true);
  assert.equal(isVerified(body({ ok: false, error: "RPC did not respond" })), false, "timeout");
  assert.equal(isVerified(body({ ok: true, succeeded: false, poolInKeys: true })), false, "failed tx");
  assert.equal(isVerified(body({ ok: true, succeeded: true, poolInKeys: false })), false, "other pool");
  assert.equal(isVerified(body(null)), false);
  assert.equal(isVerified({ result: {}, proof: { ok: true, succeeded: true, poolInKeys: true } }), false, "no sell shown");
});
