import { test } from "node:test";
import assert from "node:assert/strict";
import { stopLadder } from "./ladder.mjs";
import { DEMOS, DEMO_DEFAULT } from "./api-replay.mjs";
import { replay } from "./replay.mjs";
import { INTERVAL } from "./rehearse.mjs";

const c = (t, o, h, l, cl) => [t, o, h, l, cl, 0];

test("each distance reports its first touch, closes at or below and the window end", () => {
  const candles = [c(0, 100, 101, 99, 100), c(900, 100, 100, 92, 94), c(1800, 94, 96, 88, 89), c(2700, 89, 97, 89, 96)];
  const rows = stopLadder(candles, 100, [5, 10, 15]);
  assert.deepEqual(rows.map(r => [r.pct, r.touched, r.firstTouch, r.closesBelow, r.endedBelow]), [
    [5, true, 900, 2, false],
    [10, true, 1800, 1, false],
    [15, false, null, 0, false],
  ]);
  assert.equal(Math.round(rows[0].deepestBps), Math.round((95 - 88) / 95 * 10000));
  assert.equal(rows[2].deepestBps, null);
});

test("an empty window or a missing entry gives no ladder", () => {
  assert.deepEqual(stopLadder([], 1), []);
  assert.deepEqual(stopLadder([c(0, 1, 1, 1, 1)], 0), []);
});

test("the 10% rung agrees with the recorded FARTCOIN replay", () => {
  const fx = DEMOS[DEMO_DEFAULT.id];
  const r = replay({ candles: fx.candles, interval: INTERVAL, trades: fx.trades, stop: DEMO_DEFAULT.stop, entry: DEMO_DEFAULT.entry });
  const candles = fx.candles.map(c => [c.t, c.o, c.h, c.l, c.c, c.v]);
  const ten = stopLadder(candles, r.entry, [10])[0];
  assert.ok(Math.abs(ten.stop - r.stop) / r.stop < 1e-3);
  assert.equal(ten.firstTouch, r.trigger.candleStart);
  assert.equal(ten.closesBelow, r.closesBelow);
});
