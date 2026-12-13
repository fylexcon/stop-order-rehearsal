// Section artwork for the landing page. Every shape is drawn from real data
// (recorded replay candles, the pool study rows) or from the published verdict
// rules; nothing here adds a number that is not already on the page.
import type { Candle } from "./rehearsal";

type Row = { name: string; touchRate: number; recoveryRate: number | null };

function closesPath(candles: Candle[], w: number, h: number, pad = 4, lo?: number, hi?: number) {
  const low = lo ?? Math.min(...candles.map(c => c[3]));
  const high = hi ?? Math.max(...candles.map(c => c[2]));
  const t0 = candles[0][0];
  const span = candles.at(-1)![0] - t0 || 1;
  const y = (p: number) => pad + (h - 2 * pad) * (high - p) / (high - low || 1);
  const pts = candles.map(c => [((c[0] - t0) / span) * w, y(c[4])] as const);
  return { line: pts.map(([x, yy], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`).join(""), y, pts };
}

/** Engraved ribbon: the recorded replay's closes, repeated as offset contour lines. */
export function DataRule({ candles, stop, id }: { candles: Candle[]; stop: number | null; id: string }) {
  const W = 1200, H = 64;
  const { line, y } = closesPath(candles, W, H, 10);
  return (
    <div className="art-rule" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <pattern id={`${id}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
            <path d="M0 0V6" stroke="var(--accent)" strokeWidth="1.2" opacity=".35" />
          </pattern>
        </defs>
        {stop != null && <rect x="0" y={y(stop)} width={W} height={H - y(stop)} fill={`url(#${id}-hatch)`} />}
        {[0, 1, 2, 3].map(k => (
          <path key={k} d={line} transform={`translate(0 ${k * 5 - 7})`} fill="none" stroke="var(--text)"
            strokeWidth={k === 1 ? 1.6 : .7} opacity={k === 1 ? .85 : .22} vectorEffect="non-scaling-stroke" />
        ))}
        {stop != null && <path d={`M0 ${y(stop)}H${W}`} stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
      </svg>
    </div>
  );
}

/** Replay card art: closes as a woodcut line; everything below the stop is hatched red. */
export function TraceArt({ candles, stop, sell, id }: { candles: Candle[]; stop: number | null; sell: number | null; id: string }) {
  const W = 220, H = 92;
  const lows = candles.map(c => c[3]);
  const lo = Math.min(...lows, sell ?? Infinity), hi = Math.max(...candles.map(c => c[2]));
  const { line, y, pts } = closesPath(candles, W, H, 6, lo, hi);
  const area = `${line}L${W} ${H}L0 ${H}Z`;
  return (
    <svg className="art-trace" aria-hidden="true" viewBox={`0 0 ${W} ${H}`} fill="none">
      <defs>
        <pattern id={`${id}-h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
          <path d="M0 0V5" stroke="var(--accent)" strokeWidth="1.1" />
        </pattern>
        <clipPath id={`${id}-below`}><rect x="0" y={stop != null ? y(stop) : H} width={W} height={H} /></clipPath>
        <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--text)" stopOpacity=".1" />
          <stop offset="1" stopColor="var(--text)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M0 ${6 + i * 16}H${W}`} stroke="var(--border)" strokeWidth=".6" />)}
      <path d={area} fill={`url(#${id}-g)`} />
      <path d={area} fill={`url(#${id}-h)`} clipPath={`url(#${id}-below)`} opacity=".55" />
      <path d={line} stroke="var(--text)" strokeWidth="1.7" strokeLinejoin="round" />
      {stop != null && <path d={`M0 ${y(stop)}H${W}`} stroke="var(--accent)" strokeWidth="1.3" strokeDasharray="4 3" />}
      {stop != null && sell != null && (
        <g>
          <rect x={W - 14} y={y(stop)} width="8" height={Math.max(1.5, y(sell) - y(stop))} fill="var(--accent)" />
          <circle cx={W - 10} cy={y(sell)} r="3.2" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.6" />
        </g>
      )}
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="2.6" fill="var(--text)" />
    </svg>
  );
}

/**
 * Study rosette: one spoke per pool. Spoke length is that pool's touch rate,
 * the red arc on the spoke is its recovery rate among touched windows.
 */
export function StudyRosette({ rows }: { rows: Row[] }) {
  const S = 320, c = S / 2, r0 = 34, r1 = 140;
  const maxTouch = Math.max(...rows.map(r => r.touchRate), 0.0001);
  const sorted = [...rows].sort((a, b) => b.touchRate - a.touchRate);
  return (
    <svg className="art-rosette" viewBox={`0 0 ${S} ${S}`} role="img"
      aria-label={`${rows.length} pools drawn as spokes: length is how often each touched a 10% stop, the red mark is how often touched windows closed back above it.`}>
      {[0.25, 0.5, 0.75, 1].map(f => (
        <circle key={f} cx={c} cy={c} r={r0 + (r1 - r0) * f} fill="none" stroke="var(--border)" strokeWidth=".8" strokeDasharray={f === 1 ? "0" : "2 4"} />
      ))}
      {sorted.map((r, i) => {
        const a = (i / sorted.length) * Math.PI * 2 - Math.PI / 2;
        const len = r0 + (r1 - r0) * (r.touchRate / maxTouch);
        const cos = Math.cos(a), sin = Math.sin(a);
        const x0 = c + cos * r0, y0 = c + sin * r0, x1 = c + cos * len, y1 = c + sin * len;
        const rec = r.recoveryRate;
        return (
          <g key={r.name + i}>
            <title>{`${r.name}: touched in ${(r.touchRate * 100).toFixed(1)}% of windows${rec == null ? "" : `, ${(rec * 100).toFixed(1)}% closed back above`}`}</title>
            <path d={`M${x0} ${y0}L${x1} ${y1}`} stroke="var(--text)" strokeWidth={r.touchRate === 0 ? .8 : 2.2} strokeLinecap="round" opacity={r.touchRate === 0 ? .35 : .9} />
            {rec != null && (
              <path d={`M${x0} ${y0}L${x0 + (x1 - x0) * rec} ${y0 + (y1 - y0) * rec}`} stroke="var(--accent)" strokeWidth="4.2" strokeLinecap="round" />
            )}
            <circle cx={x1} cy={y1} r={r.touchRate === 0 ? 1.8 : 3} fill={r.touchRate === 0 ? "var(--border-strong)" : "var(--surface)"} stroke="var(--text)" strokeWidth="1.2" />
          </g>
        );
      })}
      <circle cx={c} cy={c} r={r0 - 6} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1" />
      <text x={c} y={c + 4} textAnchor="middle" className="art-rosette-core">−10%</text>
    </svg>
  );
}

/** Step glyphs for "How it works", cut from the wick replay's own candles. */
export function StepArt({ step, candles, stop, entry }: { step: 0 | 1 | 2; candles: Candle[]; stop: number | null; entry: number | null }) {
  const W = 240, H = 70;
  const lo = Math.min(...candles.map(c => c[3])), hi = Math.max(...candles.map(c => c[2]));
  const y = (p: number) => 6 + (H - 12) * (hi - p) / (hi - lo || 1);
  const trig = stop == null ? -1 : candles.findIndex(c => c[3] <= stop);
  const bw = W / candles.length;
  return (
    <svg className="art-step" aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {step === 0 && <>
        {entry != null && <path d={`M0 ${y(entry)}H${W}`} stroke="var(--entry)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />}
        {stop != null && <path d={`M0 ${y(stop)}H${W}`} stroke="var(--accent)" strokeWidth="1.4" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
        {entry != null && stop != null && <rect x="0" y={y(entry)} width={W} height={y(stop) - y(entry)} fill="var(--accent-soft)" opacity=".6" />}
      </>}
      {step >= 1 && candles.map((c, i) => {
        const up = c[4] >= c[1];
        const hot = step === 2 && i === trig;
        const dim = step === 2 && i !== trig;
        return (
          <g key={c[0]} opacity={dim ? .25 : 1}>
            <path d={`M${i * bw + bw / 2} ${y(c[2])}V${y(c[3])}`} stroke={hot ? "var(--accent)" : "var(--text)"} strokeWidth=".8" vectorEffect="non-scaling-stroke" />
            <rect x={i * bw + bw * .18} width={bw * .64} y={Math.min(y(c[1]), y(c[4]))} height={Math.max(.8, Math.abs(y(c[1]) - y(c[4])))}
              fill={hot ? "var(--accent)" : up ? "var(--surface)" : "var(--text)"} stroke={hot ? "var(--accent)" : "var(--text)"} strokeWidth=".6" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {step >= 1 && stop != null && <path d={`M0 ${y(stop)}H${W}`} stroke="var(--accent)" strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Small diagram of each verdict rule (illustrative shapes, not data). */
export function VerdictGlyph({ verdict }: { verdict: string }) {
  const stopY = 16;
  const paths: Record<string, React.ReactNode> = {
    no_touch: <path d="M2 10 L12 6 L22 9 L32 4 L42 8" />,
    wick_only: <><path d="M2 8 L12 6 L18 9 L22 26 L26 9 L34 7 L42 6" /></>,
    gap_through: <><path d="M2 6 L14 7 L18 8" /><path d="M24 28 L32 26 L42 27" /><path d="M18 8 L24 28" strokeDasharray="2 2" opacity=".5" /></>,
    clean_stop_out: <path d="M2 6 L12 8 L18 18 L26 22 L34 24 L42 25" />,
    abstain: <><path d="M2 9 L10 7 L14 8" /><path d="M30 10 L36 8 L42 9" /><path d="M17 8 H27" strokeDasharray="1.5 3" /></>,
  };
  return (
    <svg className="art-verdict" aria-hidden="true" viewBox="0 0 44 32" fill="none" stroke="var(--text)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M0 ${stopY}H44`} stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 2.5" />
      {paths[verdict] ?? null}
    </svg>
  );
}

/** Topographic field: both replays' closes stacked as contour lines. */
export function ContourField({ series }: { series: Candle[][] }) {
  const W = 600, H = 300;
  const lines: React.ReactNode[] = [];
  series.forEach((candles, s) => {
    const { line } = closesPath(candles, W, 70, 0);
    for (let k = 0; k < 9; k++) {
      lines.push(
        <path key={`${s}-${k}`} d={line} transform={`translate(0 ${20 + s * 130 + k * 11})`} fill="none"
          stroke={k === 4 ? "var(--accent)" : "var(--text)"} strokeWidth={k === 4 ? 1.4 : .7} opacity={k === 4 ? .7 : .14 + k * .02} />,
      );
    }
  });
  return <svg className="art-contour" aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">{lines}</svg>;
}
