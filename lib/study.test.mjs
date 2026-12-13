import test from "node:test";
import assert from "node:assert/strict";
import { rows, study, studyCsv } from "./study.mjs";

test("study reproduces the corrected 18-pool sample and per-pool medians", () => {
  assert.deepEqual(study, { pools: 18, touchedPools: 14, touchRate: "14.77%", recoveryRate: "42.55%" });
  assert.equal(new Set(rows.map(r => r.pool)).size, 18);
  assert.ok(rows.some(r => r.mint === "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"));
  assert.deepEqual(["windows", "touches", "recoveries"].map(k => rows.reduce((sum, r) => sum + r[k], 0)),
    [15532, 2082, 835]);
});

test("CSV preserves pool addresses and counts and leaves undefined recovery rates blank", () => {
  const [header, ...lines] = studyCsv().trimEnd().split("\r\n");
  assert.match(header, /touch_pct,recovery_pct_of_touches$/);
  assert.equal(lines.length, 18);
  assert.equal(lines.filter(line => line.endsWith(",")).length, 4);
  for (const [i, line] of lines.entries()) {
    const [, pool, mint, stop, windows, touches, recovered, touchPct, recoveryPct] = line.split(",");
    assert.equal(pool, rows[i].pool);
    assert.equal(mint, rows[i].mint);
    assert.equal(stop, "10");
    assert.equal(touchPct, (touches / windows * 100).toFixed(6));
    assert.equal(recoveryPct, +touches ? (recovered / touches * 100).toFixed(6) : "");
  }
});
