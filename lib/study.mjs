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

function medianPercent(rates) {
  const sorted = rates.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return (100 * median).toFixed(2) + "%";
}

const recoveries = rows.map(r => r.recoveryRate).filter(r => r !== null);
export const study = {
  pools: rows.length,
  touchedPools: recoveries.length,
  touchRate: medianPercent(rows.map(r => r.touchRate)),
  recoveryRate: medianPercent(recoveries),
};

export function studyCsv() {
  const header = "pair,pool,mint,stop_pct,windows_24h,touches,closed_above_after_touch,touch_pct,recovery_pct_of_touches";
  const lines = rows.map(r => [
    '"' + r.name.replaceAll('"', '""') + '"', r.pool, r.mint, 10, r.windows, r.touches, r.recoveries,
    (r.touchRate * 100).toFixed(6), r.recoveryRate === null ? "" : (r.recoveryRate * 100).toFixed(6),
  ].join(","));
  return [header, ...lines, ""].join("\r\n");
}
