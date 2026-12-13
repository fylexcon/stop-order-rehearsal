import test from "node:test";
import assert from "node:assert/strict";
import { rows, study, studyStats, studyCsv, layoutStripDots } from "./study.mjs";

test("study reproduces the corrected 18-pool sample and per-pool medians", () => {
  assert.deepEqual(study, { pools: 18, touchedPools: 14, touchRate: "14.77%", recoveryRate: "42.55%" });
  assert.equal(new Set(rows.map(r => r.pool)).size, 18);
  assert.ok(rows.some(r => r.mint === "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"));
  assert.deepEqual(["windows", "touches", "recoveries"].map(k => rows.reduce((sum, r) => sum + r[k], 0)),
    [15532, 2082, 835]);
  assert.equal(studyStats.totalWindows, 15532);
  assert.equal(studyStats.totalTouches, 2082);
  assert.equal(studyStats.totalRecoveries, 835);
  assert.equal(studyStats.untouchedPools, 4);
  assert.equal(studyStats.touch.min, 0);
  assert.equal((studyStats.touch.max * 100).toFixed(2), "24.22");
  assert.equal((studyStats.recovery.min * 100).toFixed(2), "20.41");
  assert.equal((studyStats.recovery.max * 100).toFixed(2), "88.46");
});

test("beeswarm dot layout separates all 18 touch dots and 14 recovery dots without overlap", () => {
  const radius = 5;
  const gap = 2;
  const minDist = radius * 2 + gap;
  for (const [points, maxValue] of [
    [rows.map(r => ({ id: r.pool, value: r.touchRate })), 0.3],
    [rows.filter(r => r.recoveryRate !== null).map(r => ({ id: r.pool, value: r.recoveryRate })), 1],
  ]) {
    const dots = layoutStripDots(points, { maxValue, width: 460, padL: 16, padR: 16, baselineY: 58, radius, gap });
    assert.equal(dots.length, points.length);
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const d = Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y);
        assert.ok(d >= minDist - 1e-4, `dots ${dots[i].id} and ${dots[j].id} collided: ${d}`);
      }
    }
  }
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

test("distance curve uses the same pools and agrees with the 10% headline", async () => {
  const { distanceCurve, study, studyStats } = await import("./study.mjs");
  assert.deepEqual(distanceCurve.map(d => d.pct), [5, 10, 15, 20, 25, 30]);
  const ten = distanceCurve.find(d => d.pct === 10);
  assert.equal(ten.pools, study.pools);
  assert.equal(ten.windows, studyStats.totalWindows);
  assert.equal(ten.touches, studyStats.totalTouches);
  assert.equal((100 * ten.medianTouchRate).toFixed(2) + "%", study.touchRate);
  for (let i = 1; i < distanceCurve.length; i++) assert.ok(distanceCurve[i].touches <= distanceCurve[i - 1].touches);
});
