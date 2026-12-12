import { test } from "node:test";
import assert from "node:assert/strict";
import fartcoin from "../data/fixtures/fartcoin-2026-11-20.json" with { type: "json" };
import chadmas from "../data/fixtures/chadmas-gap-2026-12-08.json" with { type: "json" };
import {
  buildChartGeometry,
  describeCandleRelation,
  findTimeGaps,
  findTriggerCandleIndex,
  formatAxisPrice,
  formatCandleUtcRange,
  formatGapUtcRange,
  formatTimeTick,
  formatUtcClock,
  getDefaultCandleIndex,
  inspectAtSvgX,
  inspectAtTimestamp,
  resolveAxisLabelPositions,
  stepCandleKeyboard,
} from "../app/components/chart-inspector.mjs";

const toTuples = (list) => list.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v]);

test("UTC formatting handles same-day, midnight rollover, and axis prices", () => {
  assert.equal(formatCandleUtcRange(1795176000, 900), "2026-11-20 12:00–12:15 UTC");
  // 23:45 -> next day 00:00
  assert.equal(formatCandleUtcRange(1795218300, 900), "2026-11-20 23:45–11-21 00:00 UTC");
  assert.equal(formatGapUtcRange(1796770800, 1796771700), "2026-12-08 23:00–23:15 UTC");
  assert.equal(formatUtcClock(1795234060), "04:07:40 UTC");
  assert.equal(formatTimeTick(1795176000, false), "12:00");
  assert.equal(formatTimeTick(1795176000, true), "11-20 12:00");
  assert.equal(formatAxisPrice(0.000264058), "$0.0002641");
  assert.equal(formatAxisPrice(0.07284), "$0.07284");
  assert.equal(formatAxisPrice(123.4567), "$123.457");
  assert.equal(formatAxisPrice(1234.56), "$1,234.6");
});

test("findTimeGaps detects missing intervals in Chadmas fixture and none in FARTCOIN", () => {
  const fCandles = toTuples(fartcoin.candles);
  const cCandles = toTuples(chadmas.candles);
  assert.deepEqual(findTimeGaps(fCandles, 900), []);
  assert.deepEqual(findTimeGaps(cCandles, 900), [{ from: 1796770800, to: 1796771700 }]);
});

test("inspectAtTimestamp and inspectAtSvgX return exact candles and never invent prices across gaps", () => {
  const cCandles = toTuples(chadmas.candles);
  const geo = buildChartGeometry(cCandles, { stop: 0.000264058, entry: chadmas.candles[0].o, interval: 900 });

  // First candle hit
  const firstHit = inspectAtTimestamp(cCandles, 900, cCandles[0][0] + 100);
  assert.equal(firstHit.kind, "candle");
  assert.equal(firstHit.index, 0);
  assert.deepEqual(firstHit.candle, cCandles[0]);

  // Gap hit: between candle 44 (1796769900..1796770800) and candle 45 (1796771700..1796772600)
  const gapMidT = 1796770800 + 450;
  const gapHit = inspectAtTimestamp(cCandles, 900, gapMidT);
  assert.equal(gapHit.kind, "gap");
  assert.equal(gapHit.from, 1796770800);
  assert.equal(gapHit.to, 1796771700);
  assert.equal("candle" in gapHit, false);

  // SVG X inside the gap produces the exact same gap result
  const svgGapHit = inspectAtSvgX(cCandles, 900, geo, geo.x(gapMidT));
  assert.equal(svgGapHit.kind, "gap");
  assert.equal(svgGapHit.from, 1796770800);
  assert.equal(svgGapHit.to, 1796771700);

  // Last candle right boundary stays on the last candle
  const lastIdx = cCandles.length - 1;
  const endHit = inspectAtTimestamp(cCandles, 900, cCandles[lastIdx][0] + 900);
  assert.equal(endHit.kind, "candle");
  assert.equal(endHit.index, lastIdx);

  // Out of plot bounds returns none when unclamped, clamps during horizontal drag
  assert.equal(inspectAtSvgX(cCandles, 900, geo, geo.padL - 10).kind, "none");
  assert.equal(inspectAtSvgX(cCandles, 900, geo, geo.padL - 10, { clampToPlot: true }).index, 0);
  assert.equal(inspectAtSvgX(cCandles, 900, geo, geo.width + 50, { clampToPlot: true }).index, lastIdx);
});

test("keyboard navigation steps strictly across observed candles with bounds and shortcuts", () => {
  assert.deepEqual(stepCandleKeyboard(12, 47, "ArrowLeft", 12), { kind: "candle", index: 11 });
  assert.deepEqual(stepCandleKeyboard(12, 47, "ArrowRight", 12), { kind: "candle", index: 13 });
  assert.deepEqual(stepCandleKeyboard(0, 47, "ArrowLeft", 12), { kind: "candle", index: 0 });
  assert.deepEqual(stepCandleKeyboard(46, 47, "ArrowRight", 12), { kind: "candle", index: 46 });
  assert.deepEqual(stepCandleKeyboard(20, 47, "Home", 12), { kind: "candle", index: 0 });
  assert.deepEqual(stepCandleKeyboard(20, 47, "End", 12), { kind: "candle", index: 46 });
  assert.deepEqual(stepCandleKeyboard(20, 47, "t", 12), { kind: "candle", index: 12 });
  assert.deepEqual(stepCandleKeyboard(20, 47, "T", 12), { kind: "candle", index: 12 });
  assert.equal(stepCandleKeyboard(20, 47, "t", -1), null);
  assert.deepEqual(stepCandleKeyboard(20, 47, "Escape", 12), { kind: "reset" });
  assert.equal(stepCandleKeyboard(20, 47, "Enter", 12), null);
});

test("default index, trigger lookup, and relation classification use result-derived values only", () => {
  const fCandles = toTuples(fartcoin.candles);
  const triggerStart = 1795233600;
  assert.equal(findTriggerCandleIndex(fCandles, triggerStart), 64);
  assert.equal(getDefaultCandleIndex(fCandles, triggerStart), 64);
  assert.equal(getDefaultCandleIndex(fCandles, null), fCandles.length - 1);

  const stop = 0.07284;
  assert.equal(describeCandleRelation(fCandles[64], { stop, triggerStart }).code, "trigger");
  assert.equal(describeCandleRelation([1000, 0.08, 0.081, 0.075, 0.079, 1], { stop, triggerStart }).code, "above_stop");
  assert.equal(describeCandleRelation([1000, 0.074, 0.075, 0.071, 0.073, 1], { stop, triggerStart }).code, "wicked_below");
  assert.equal(describeCandleRelation([1000, 0.074, 0.075, 0.071, 0.072, 1], { stop, triggerStart }).code, "closed_below");
  assert.equal(describeCandleRelation([1000, 0.074, 0.075, 0.071, 0.072, 1], { stop: null }).code, "observed");
});

test("axis collision resolver separates tight stop and entry labels while keeping higher priority pinned", () => {
  const pos = resolveAxisLabelPositions(
    [
      { id: "stop", y: 120, priority: 2 },
      { id: "entry", y: 117, priority: 1 },
    ],
    24,
    280,
    18,
  );
  assert.equal(pos.get("stop").y, 120);
  assert.ok(Math.abs(pos.get("entry").y - pos.get("stop").y) >= 18);
});

test("geometry keeps candle bars within their time slot across sparse gaps and includes tie range in domain", () => {
  // Two candles 10 hours apart: bar width must stay bounded to a single 15m slot
  const sparse = [
    [1796700000, 1.0, 1.05, 0.98, 1.02, 10],
    [1796736000, 0.99, 1.01, 0.95, 0.97, 10],
  ];
  const geo = buildChartGeometry(sparse, {
    stop: 0.96,
    entry: 1.02,
    printTie: { count: 2, gapBpsMin: 10, gapBpsMax: 400, priceMin: 0.9, priceMax: 0.959 },
    interval: 900,
  });
  assert.ok(geo.barW <= geo.slotW, `barW (${geo.barW}) must fit within slotW (${geo.slotW})`);
  assert.ok(geo.lo < 0.9, "domain must cover printTie.priceMin");
  assert.equal(geo.gaps.length, 1);
  assert.deepEqual(geo.gaps[0], { from: 1796700900, to: 1796736000 });
});

test("vertical slider keys follow the observed candle order", () => {
  assert.deepEqual(stepCandleKeyboard(2, 4, "ArrowUp"), { kind: "candle", index: 3 });
  assert.deepEqual(stepCandleKeyboard(2, 4, "ArrowDown"), { kind: "candle", index: 1 });
});

test("dense mobile candle bodies stay inside each observed interval", () => {
  const geo = buildChartGeometry(toTuples(fartcoin.candles), { width: 270, padR: 80 });
  assert.ok(geo.barW > 0 && geo.barW < geo.slotW);
});
