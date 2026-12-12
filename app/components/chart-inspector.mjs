// Pure geometry, hit-testing, UTC formatting, and keyboard navigation helpers
// for the interactive Stop Rehearsal candlestick chart. No I/O, no invented prices.

/**
 * @typedef {[number, number, number, number, number, number]} CandleTuple
 * @typedef {{ count: number, gapBpsMin: number, gapBpsMax: number, priceMin: number, priceMax: number }} PrintTie
 * @typedef {{ from: number, to: number }} TimeGap
 */

/** Compact UTC HH:MM for axis ticks; prefixes MM-DD when `showDate` is true. */
export function formatTimeTick(t, showDate = false) {
  if (!Number.isFinite(t)) return "";
  const iso = new Date(t * 1000).toISOString();
  return showDate ? `${iso.slice(5, 10)} ${iso.slice(11, 16)}` : iso.slice(11, 16);
}

/** Exact UTC time HH:MM:SS UTC for observed print timestamps. */
export function formatUtcClock(t) {
  if (t == null || !Number.isFinite(t)) return "—";
  return new Date(t * 1000).toISOString().slice(11, 19) + " UTC";
}

/** UTC range label for a single candle: "YYYY-MM-DD HH:MM–HH:MM UTC". */
export function formatCandleUtcRange(t, interval = 900) {
  if (!Number.isFinite(t)) return "—";
  const a = new Date(t * 1000).toISOString();
  const b = new Date((t + interval) * 1000).toISOString();
  const dayA = a.slice(0, 10);
  const dayB = b.slice(0, 10);
  if (dayA === dayB) return `${dayA} ${a.slice(11, 16)}–${b.slice(11, 16)} UTC`;
  return `${dayA} ${a.slice(11, 16)}–${dayB.slice(5)} ${b.slice(11, 16)} UTC`;
}

/** UTC range label for an empty interval with no returned candle. */
export function formatGapUtcRange(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return "—";
  return formatCandleUtcRange(from, Math.max(0, to - from));
}

/** Compact price label sized to fit cleanly on the SVG right price rail. */
export function formatAxisPrice(p) {
  if (p == null || !Number.isFinite(p)) return "—";
  if (p >= 1000) return "$" + p.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (p >= 1) return "$" + p.toFixed(3);
  if (p >= 0.0001) return "$" + p.toPrecision(4);
  return "$" + p.toPrecision(3);
}

/** Find all missing time intervals where consecutive observed candles jump past `interval`. */
export function findTimeGaps(candles, interval = 900) {
  /** @type {TimeGap[]} */
  const gaps = [];
  if (!Array.isArray(candles) || candles.length < 2 || !Number.isFinite(interval) || interval <= 0) return gaps;
  for (let i = 0; i < candles.length - 1; i++) {
    const expectedNext = candles[i][0] + interval;
    const actualNext = candles[i + 1][0];
    if (actualNext > expectedNext) {
      gaps.push({ from: expectedNext, to: actualNext });
    }
  }
  return gaps;
}

/** Index of the trigger candle matching `triggerStart`, or -1. */
export function findTriggerCandleIndex(candles, triggerStart) {
  if (!Array.isArray(candles) || !candles.length || !Number.isFinite(triggerStart)) return -1;
  return candles.findIndex((c) => c[0] === triggerStart);
}

/** Default resting candle index: trigger candle when present, otherwise the last observed candle. */
export function getDefaultCandleIndex(candles, triggerStart) {
  if (!Array.isArray(candles) || !candles.length) return -1;
  const idx = findTriggerCandleIndex(candles, triggerStart);
  return idx >= 0 ? idx : candles.length - 1;
}

/**
 * Resolve vertical label collisions on the right price rail.
 * Items with higher `priority` keep their exact target Y; lower-priority items
 * nudge within [minY, maxY] to maintain at least `minGap` spacing.
 * @param {Array<{ id: string, y: number, priority: number }>} items
 * @param {number} minY
 * @param {number} maxY
 * @param {number} [minGap]
 */
export function resolveAxisLabelPositions(items, minY, maxY, minGap = 17) {
  /** @type {Array<{ id: string, y: number, rawY: number, priority: number }>} */
  const placed = [];
  const sorted = [...items].sort((a, b) => b.priority - a.priority);
  const clamp = (v) => Math.max(minY, Math.min(maxY, v));

  for (const item of sorted) {
    const base = clamp(item.y);
    let candidate = base;
    const collides = (pos) => placed.some((p) => Math.abs(p.y - pos) < minGap);
    if (collides(candidate)) {
      let best = candidate;
      let bestDist = Infinity;
      for (let step = 1; step <= 16; step++) {
        const up = clamp(base - step * (minGap / 2));
        const down = clamp(base + step * (minGap / 2));
        if (!collides(up) && Math.abs(up - base) < bestDist) {
          best = up;
          bestDist = Math.abs(up - base);
        }
        if (!collides(down) && Math.abs(down - base) < bestDist) {
          best = down;
          bestDist = Math.abs(down - base);
        }
        if (bestDist < Infinity) break;
      }
      candidate = best;
    }
    placed.push({ id: item.id, y: candidate, rawY: base, priority: item.priority });
  }

  return new Map(placed.map((p) => [p.id, p]));
}

/**
 * Compute chart coordinate scales, gridlines, candle width, and time gaps.
 * @param {CandleTuple[]} candles
 * @param {{
 *   stop?: number | null,
 *   entry?: number | null,
 *   printPrice?: number | null,
 *   printTie?: PrintTie | null,
 *   interval?: number,
 *   width?: number,
 *   height?: number,
 *   padL?: number,
 *   padR?: number,
 *   padT?: number,
 *   padB?: number,
 * }} opts
 */
export function buildChartGeometry(candles, opts = {}) {
  const {
    stop = null,
    entry = null,
    printPrice = null,
    printTie = null,
    interval = 900,
    width = 760,
    height = 316,
    padL = 10,
    padR = 96,
    padT = 16,
    padB = 28,
  } = opts;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const values = [];
  for (const c of candles) {
    if (Number.isFinite(c[2])) values.push(c[2]);
    if (Number.isFinite(c[3])) values.push(c[3]);
  }
  if (Number.isFinite(stop) && stop > 0) values.push(stop);
  if (Number.isFinite(entry) && entry > 0) values.push(entry);
  if (Number.isFinite(printPrice) && printPrice > 0) values.push(printPrice);
  if (printTie) {
    if (Number.isFinite(printTie.priceMin) && printTie.priceMin > 0) values.push(printTie.priceMin);
    if (Number.isFinite(printTie.priceMax) && printTie.priceMax > 0) values.push(printTie.priceMax);
  }

  let lo = values.length ? Math.min(...values) : 0;
  let hi = values.length ? Math.max(...values) : 1;
  const span = hi - lo || Math.abs(hi) * 0.01 || 1;
  lo -= span * 0.07;
  hi += span * 0.07;

  const t0 = candles[0][0];
  const t1 = candles[candles.length - 1][0] + interval;
  const tSpan = Math.max(interval, t1 - t0);
  const slotCount = Math.max(1, tSpan / interval);
  const slotW = plotW / slotCount;
  const barW = Math.min(12, slotW * 0.64);

  const x = (t) => padL + ((t - t0) / tSpan) * plotW;
  const y = (p) => padT + (1 - (p - lo) / (hi - lo)) * plotH;
  const timeAtX = (svgX) => t0 + ((svgX - padL) / plotW) * tSpan;

  const priceTicks = [0.12, 0.37, 0.63, 0.88].map((frac) => {
    const value = hi - frac * (hi - lo);
    return { value, y: padT + frac * plotH };
  });

  const crossesDay = new Date(t0 * 1000).toISOString().slice(0, 10) !== new Date(t1 * 1000).toISOString().slice(0, 10);
  const timeTicks = [0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
    const t = t0 + frac * tSpan;
    return { t, x: x(t), idx, showDate: crossesDay && idx === 0 };
  });

  const gaps = findTimeGaps(candles, interval);

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    lo,
    hi,
    t0,
    t1,
    tSpan,
    slotW,
    barW,
    x,
    y,
    timeAtX,
    priceTicks,
    timeTicks,
    gaps,
  };
}

/**
 * Hit-test an SVG X coordinate against observed candles.
 * Never invents prices across missing intervals: returns `{ kind: "gap", from, to }`
 * when the coordinate falls inside a gap between observed candles.
 *
 * @param {CandleTuple[]} candles
 * @param {number} interval
 * @param {ReturnType<typeof buildChartGeometry>} geo
 * @param {number} svgX
 * @param {{ clampToPlot?: boolean }} [opts]
 */
export function inspectAtSvgX(candles, interval, geo, svgX, opts = {}) {
  if (!Array.isArray(candles) || !candles.length || !Number.isFinite(svgX)) {
    return { kind: "none" };
  }
  const minX = geo.padL;
  const maxX = geo.padL + geo.plotW;
  if (!opts.clampToPlot && (svgX < minX || svgX > maxX)) {
    return { kind: "none" };
  }
  const clampedX = Math.max(minX, Math.min(maxX, svgX));
  const cursorT = geo.timeAtX(clampedX);
  return inspectAtTimestamp(candles, interval, cursorT);
}

/**
 * Inspect an exact UTC timestamp against observed candles.
 * Returns `{ kind: "candle", index, candle }` if `cursorT` lies inside an observed
 * candle's `[t, t + interval)` slot (inclusive of `t1` on the final candle), or
 * `{ kind: "gap", from, to, cursorT }` if `cursorT` falls in a missing interval.
 *
 * @param {CandleTuple[]} candles
 * @param {number} interval
 * @param {number} cursorT
 */
export function inspectAtTimestamp(candles, interval, cursorT) {
  if (!Array.isArray(candles) || !candles.length || !Number.isFinite(cursorT)) {
    return { kind: "none" };
  }
  const firstT = candles[0][0];
  const lastIdx = candles.length - 1;
  const endT = candles[lastIdx][0] + interval;
  if (cursorT < firstT || cursorT > endT) {
    return { kind: "none" };
  }

  // Binary search for the rightmost candle with start <= cursorT.
  let lo = 0;
  let hi = lastIdx;
  let candidate = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid][0] <= cursorT) {
      candidate = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (candidate >= 0) {
    const c = candles[candidate];
    const cEnd = c[0] + interval;
    const isLastEdge = candidate === lastIdx && cursorT === cEnd;
    if (cursorT < cEnd || isLastEdge) {
      return { kind: "candle", index: candidate, candle: c };
    }
    const next = candles[candidate + 1];
    if (next) {
      return { kind: "gap", from: cEnd, to: next[0], cursorT };
    }
  }

  return { kind: "none" };
}

/**
 * Keyboard step reducer for accessible candle navigation.
 * Steps strictly across observed candles (never stops on invented prices in gaps).
 *
 * @param {number} currentIndex
 * @param {number} count
 * @param {string} key
 * @param {number} [triggerIndex]
 */
export function stepCandleKeyboard(currentIndex, count, key, triggerIndex = -1) {
  if (!Number.isFinite(count) || count <= 0) return null;
  const safeIdx = currentIndex >= 0 && currentIndex < count ? currentIndex : triggerIndex >= 0 ? triggerIndex : count - 1;
  switch (key) {
    case "ArrowDown":
    case "ArrowLeft":
      return { kind: "candle", index: Math.max(0, safeIdx - 1) };
    case "ArrowUp":
    case "ArrowRight":
      return { kind: "candle", index: Math.min(count - 1, safeIdx + 1) };
    case "Home":
      return { kind: "candle", index: 0 };
    case "End":
      return { kind: "candle", index: count - 1 };
    case "t":
    case "T":
      return triggerIndex >= 0 && triggerIndex < count ? { kind: "candle", index: triggerIndex } : null;
    case "Escape":
      return { kind: "reset" };
    default:
      return null;
  }
}

/**
 * Classify a candle's observed relation to the stop/trigger using only result-derived values.
 * @param {CandleTuple} candle
 * @param {{ stop?: number | null, triggerStart?: number | null }} ref
 */
export function describeCandleRelation(candle, ref = {}) {
  const [t, , , low, close] = candle;
  const { stop = null, triggerStart = null } = ref;
  if (Number.isFinite(triggerStart) && t === triggerStart) {
    return { code: "trigger", label: "Trigger candle" };
  }
  if (Number.isFinite(stop) && stop > 0) {
    if (low <= stop && close <= stop) {
      return { code: "closed_below", label: "Closed ≤ stop" };
    }
    if (low <= stop) {
      return { code: "wicked_below", label: "Wicked ≤ stop" };
    }
    return { code: "above_stop", label: "Above stop" };
  }
  return { code: "observed", label: "Observed candle" };
}
