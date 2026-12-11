// Candlestick chart in plain SVG. Draws entry, stop and the observed trigger print.
type Candle = [number, number, number, number, number, number];

export function ReplayChart({
  candles,
  stop,
  entry,
  printT,
  printPrice,
  interval = 900,
}: {
  candles: Candle[];
  stop: number | null;
  entry?: number | null;
  printT?: number | null;
  printPrice?: number | null;
  interval?: number;
}) {
  if (!candles.length) return null;
  const W = 760;
  const H = 300;
  const padL = 8;
  const padR = 78;
  const padT = 12;
  const padB = 26;
  const values = candles.flatMap((c) => [c[2], c[3]]);
  if (stop) values.push(stop);
  if (entry) values.push(entry);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const span = hi - lo || hi * 0.01 || 1;
  lo -= span * 0.06;
  hi += span * 0.06;
  const t0 = candles[0][0];
  const t1 = candles[candles.length - 1][0] + interval;
  const x = (t: number) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const y = (p: number) => padT + (1 - (p - lo) / (hi - lo)) * (H - padT - padB);
  const bw = Math.max(1.5, ((W - padL - padR) / candles.length) * 0.62);
  const fmt = (p: number) => (p >= 1 ? p.toFixed(3) : p.toPrecision(4));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + f * (t1 - t0));
  const hhmm = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Candle chart of the replay window with entry and stop lines">
      {ticks.map((t, k) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={padT} y2={H - padB} stroke="var(--border)" strokeWidth="1" />
          <text x={x(t)} y={H - 8} fill="var(--muted)" fontSize="10" textAnchor={k === 0 ? "start" : k === ticks.length - 1 ? "end" : "middle"} fontFamily="var(--mono)">
            {hhmm(t)}
          </text>
        </g>
      ))}
      {candles.map(([t, o, h, l, c]) => {
        const up = c >= o;
        const col = up ? "var(--up)" : "var(--down)";
        const cx = x(t + interval / 2);
        const top = y(Math.max(o, c));
        const bot = y(Math.min(o, c));
        return (
          <g key={t}>
            <line x1={cx} x2={cx} y1={y(h)} y2={y(l)} stroke={col} strokeWidth="1" />
            <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={col} />
          </g>
        );
      })}
      {entry ? (
        <g className="chart-entry">
          <line x1={padL} x2={W - padR} y1={y(entry)} y2={y(entry)} stroke="var(--entry)" strokeDasharray="4 4" />
          <text x={W - padR + 6} y={y(entry) + 4} fill="var(--entry)" fontSize="11" fontFamily="var(--mono)">
            {fmt(entry)}
          </text>
        </g>
      ) : null}
      {stop ? (
        <g className="chart-stop">
          <line x1={padL} x2={W - padR} y1={y(stop)} y2={y(stop)} stroke="var(--accent)" strokeWidth="1.5" />
          <text x={W - padR + 6} y={y(stop) + 4} fill="var(--accent)" fontSize="11" fontFamily="var(--mono)">
            {fmt(stop)}
          </text>
        </g>
      ) : null}
      {printT && printPrice ? (
        <g className="chart-first-sell">
          <circle className="chart-sell-ring" cx={x(printT)} cy={y(printPrice)} r="5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
          <circle cx={x(printT)} cy={y(printPrice)} r="5" fill="none" stroke="var(--text)" strokeWidth="2" />
          <circle cx={x(printT)} cy={y(printPrice)} r="1.5" fill="var(--text)" />
        </g>
      ) : null}
    </svg>
  );
}
