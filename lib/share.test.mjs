import { test } from "node:test";
import assert from "node:assert/strict";
import { shareQuery, isVerified } from "./share.mjs";
import { verifyTx } from "./solana.mjs";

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

test("the Solana badge needs a successful transaction, the pool and an exact known slot", () => {
  const proof = { ok: true, succeeded: true, poolInKeys: true, slot: 471999246 };
  const body = (proof, print = { tx: "t", slot: 471999246 }) => ({ result: { print }, proof });
  assert.equal(isVerified(body(proof)), true);
  for (const change of [{ ok: false }, { succeeded: false }, { poolInKeys: false }, { slot: 471999247 }, { slot: undefined }]) {
    assert.equal(isVerified(body({ ...proof, ...change })), false);
  }
  for (const slot of [null, undefined, -1, 1.5, "471999246"]) {
    assert.equal(isVerified(body({ ...proof, slot }, { tx: "t", slot })), false);
  }
  assert.equal(isVerified(body(proof, { slot: proof.slot, tx: null })), false);
  assert.equal(isVerified(body(null)), false);
  assert.equal(isVerified({ result: {}, proof }), false, "no sell shown");
});

test("missing RPC metadata does not prove transaction success", async () => {
  const result = { slot: 42, transaction: { message: { accountKeys: ["pool"] } } };
  const fetchImpl = async () => Response.json({ result });
  const proof = await verifyTx("tx", "pool", { fetchImpl });
  assert.equal(proof.succeeded, false);
});
