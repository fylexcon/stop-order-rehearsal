import original from "../research/data/s3-stops.json" with { type: "json" };
import canonicalWif from "../research/data/s3-stops-wif.json" with { type: "json" };

// Match research/sprint-3-ideas.md: corrected WIF and complete three-size quote checks.
// Only the candle counts from research/scripts/s3-stops.py enter these rates.
export const rows = [...original.assets, ...canonicalWif.assets]
  .filter(a => a.tiers?.[10] && [100, 1000, 5000].every(size => Number.isFinite(a.impact?.[size])))
  .map(({ name, pool, mint, tiers }) => {
    const [windows, touches, recoveries] = tiers[10];
    return {
      name, pool, mint, windows, touches, recoveries,
      touchRate: touches / windows,
      recoveryRate: touches ? recoveries / touches : null,
    };
  });

function quantile(sorted, p) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function medianPercent(rates) {
  const sorted = [...rates].sort((a, b) => a - b);
  return (100 * quantile(sorted, 0.5)).toFixed(2) + "%";
}

function summarizeRates(rates) {
  const sorted = [...rates].sort((a, b) => a - b);
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    q1: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    q3: quantile(sorted, 0.75),
    max: sorted[sorted.length - 1] ?? 0,
  };
}

const recoveries = rows.map(r => r.recoveryRate).filter(r => r !== null);
export const study = {
  pools: rows.length,
  touchedPools: recoveries.length,
  touchRate: medianPercent(rows.map(r => r.touchRate)),
  recoveryRate: medianPercent(recoveries),
};

export const studyStats = {
  totalWindows: rows.reduce((sum, r) => sum + r.windows, 0),
  totalTouches: rows.reduce((sum, r) => sum + r.touches, 0),
  totalRecoveries: rows.reduce((sum, r) => sum + r.recoveries, 0),
  untouchedPools: rows.filter(r => r.touches === 0).length,
  touch: summarizeRates(rows.map(r => r.touchRate)),
  recovery: summarizeRates(recoveries),
};

/**
 * Deterministic beeswarm dodging along a horizontal strip so every dot keeps its
 * exact x value while never colliding with neighbors.
 */
export function layoutStripDots(
  points,
  { maxValue = 1, width = 460, padL = 16, padR = 16, baselineY = 58, radius = 5, gap = 2 } = {},
) {
  const span = Math.max(1e-9, maxValue);
  const innerW = width - padL - padR;
  const minDist = radius * 2 + gap;
  const minDistSq = minDist * minDist;
  const sorted = [...points].sort((a, b) => a.value - b.value || String(a.id).localeCompare(String(b.id)));
  const placed = [];

  for (const pt of sorted) {
    const x = padL + (Math.max(0, Math.min(span, pt.value)) / span) * innerW;
    // Collect candidate y positions: baseline, then exact tangents around each nearby dot.
    const nearby = placed.filter(p => Math.abs(p.x - x) < minDist);
    const candidates = [baselineY];
    for (const p of nearby) {
      const dx = x - p.x;
      const dy = Math.sqrt(Math.max(0, minDistSq - dx * dx)) + 0.05;
      candidates.push(p.y - dy, p.y + dy);
    }
    candidates.sort((a, b) => Math.abs(a - baselineY) - Math.abs(b - baselineY) || a - b);
    let chosenY = baselineY;
    for (const cy of candidates) {
      const clear = nearby.every(p => (x - p.x) ** 2 + (cy - p.y) ** 2 >= minDistSq - 1e-6);
      if (clear) {
        chosenY = cy;
        break;
      }
    }
    placed.push({ ...pt, x, y: chosenY });
  }
  return placed;
}

export function studyCsv() {
  const header = "pair,pool,mint,stop_pct,windows_24h,touches,closed_above_after_touch,touch_pct,recovery_pct_of_touches";
  const lines = rows.map(r => [
    '"' + r.name.replaceAll('"', '""') + '"', r.pool, r.mint, 10, r.windows, r.touches, r.recoveries,
    (r.touchRate * 100).toFixed(6), r.recoveryRate === null ? "" : (r.recoveryRate * 100).toFixed(6),
  ].join(","));
  return [header, ...lines, ""].join("\r\n");
}
