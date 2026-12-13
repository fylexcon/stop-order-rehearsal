"use client";

import { Count } from "./motion";
import { useMemo, useState, useRef } from "react";
import { layoutStripDots } from "@/lib/study.mjs";

export type StudyRow = {
  name: string;
  pool: string;
  mint: string;
  windows: number;
  touches: number;
  recoveries: number;
  touchRate: number;
  recoveryRate: number | null;
};

export type StudyHeadline = {
  pools: number;
  touchedPools: number;
  touchRate: string;
  recoveryRate: string;
};

type RateSummary = {
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
};

export type StudyStats = {
  totalWindows: number;
  totalTouches: number;
  totalRecoveries: number;
  untouchedPools: number;
  touch: RateSummary;
  recovery: RateSummary;
};

const W = 370;
const H = 120;
const PAD_L = 16;
const PAD_R = 16;
const BASELINE_Y = 62;
const RADIUS = 5;
const GAP = 2;

const fmtPct = (rate: number, digits = 1) => (rate * 100).toFixed(digits) + "%";

function scaleX(value: number, maxValue: number) {
  return PAD_L + (Math.max(0, Math.min(maxValue, value)) / maxValue) * (W - PAD_L - PAD_R);
}

function niceTouchMax(maxRate: number) {
  return Math.max(0.3, Math.ceil(maxRate * 10) / 10);
}

export function StudyStrip({
  rows,
  study,
  stats,
}: {
  rows: StudyRow[];
  study: StudyHeadline;
  stats: StudyStats;
}) {
  const strips = useRef<HTMLDivElement>(null);
  const [tabStop, setTabStop] = useState(0);
  const [focused, setFocused] = useState<string | null>(null);
  const [hoveredPool, setHoveredPool] = useState<string | null>(null);
  const [pinnedPool, setPinnedPool] = useState<string | null>(null);

  const activePool = hoveredPool ?? focused ?? pinnedPool;
  const activeRow = useMemo(
    () => (activePool ? rows.find((r) => r.pool === activePool) ?? null : null),
    [rows, activePool],
  );

  const touchMax = niceTouchMax(stats.touch.max);
  const touchTicks = useMemo(() => {
    const steps = Math.round(touchMax * 10);
    return Array.from({ length: steps + 1 }, (_, i) => i / 10);
  }, [touchMax]);
  const recoveryTicks = [0, 0.25, 0.5, 0.75, 1];

  const touchDots = useMemo(
    () =>
      layoutStripDots(
        rows.map((r) => ({ id: r.pool, row: r, value: r.touchRate })),
        { maxValue: touchMax, width: W, padL: PAD_L, padR: PAD_R, baselineY: BASELINE_Y, radius: RADIUS, gap: GAP },
      ) as Array<{ id: string; row: StudyRow; value: number; x: number; y: number }>,
    [rows, touchMax],
  );

  const recoveryDots = useMemo(
    () =>
      layoutStripDots(
        rows
          .filter((r): r is StudyRow & { recoveryRate: number } => r.recoveryRate !== null)
          .map((r) => ({ id: r.pool, row: r, value: r.recoveryRate })),
        { maxValue: 1, width: W, padL: PAD_L, padR: PAD_R, baselineY: BASELINE_Y, radius: RADIUS, gap: GAP },
      ) as Array<{ id: string; row: StudyRow; value: number; x: number; y: number }>,
    [rows],
  );

  const togglePin = (pool: string) => setPinnedPool((prev) => (prev === pool ? null : pool));

  const renderStrip = ({
    title,
    subtitle,
    medianLabel,
    summary,
    maxValue,
    ticks,
    dots,
    accentVar,
    ariaLabel,
  }: {
    title: string;
    subtitle: string;
    medianLabel: string;
    summary: RateSummary;
    maxValue: number;
    ticks: number[];
    dots: Array<{ id: string; row: StudyRow; value: number; x: number; y: number }>;
    accentVar: string;
    ariaLabel: string;
  }) => {
    const medX = scaleX(summary.median, maxValue);
    const q1X = scaleX(summary.q1, maxValue);
    const q3X = scaleX(summary.q3, maxValue);
    const pillW = 130;
    const pillX = Math.max(PAD_L, Math.min(W - PAD_R - pillW, medX - pillW / 2));

    return (
      <div className="study-strip-card">
        <div className="study-strip-head">
          <div>
            <span className="study-strip-k">{title}</span>
            <span className="hint">{subtitle}</span>
          </div>
          <div className="study-strip-stat">
            <strong className="num" style={{ color: accentVar }}><Count value={medianLabel} /></strong>
            <span className="hint">median</span>
          </div>
        </div>
        <svg className="study-strip-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={ariaLabel}>
          {/* Interquartile range (middle 50% of pools) */}
          <rect
            x={q1X}
            y={28}
            width={Math.max(2, q3X - q1X)}
            height={66}
            rx={4}
            fill={accentVar}
            fillOpacity={0.09}
          />
          {/* Axis ticks and gridlines */}
          {ticks.map((t, i) => {
            const tx = scaleX(t, maxValue);
            return (
              <g key={t}>
                <line x1={tx} x2={tx} y1={28} y2={96} stroke="var(--border)" strokeWidth="1" />
                <text
                  x={tx}
                  y={112}
                  fill="var(--muted)"
                  fontSize="14"
                  fontFamily="var(--mono)"
                  textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
                >
                  {Math.round(t * 100)}%
                </text>
              </g>
            );
          })}
          {/* Horizontal baseline */}
          <line x1={PAD_L} x2={W - PAD_R} y1={BASELINE_Y} y2={BASELINE_Y} stroke="var(--border-strong)" strokeWidth="1" />
          {/* Median line and pill */}
          <line x1={medX} x2={medX} y1={22} y2={96} stroke={accentVar} strokeWidth="1.5" strokeDasharray="3 3" />
          <rect x={pillX} y={4} width={pillW} height={18} rx={9} fill={accentVar} />
          <text
            x={pillX + pillW / 2}
            y={17.5}
            fill="var(--accent-ink)"
            fontSize="14"
            fontWeight="650"
            fontFamily="var(--mono)"
            textAnchor="middle"
          >
            Median {medianLabel}
          </text>
          {/* Per-pool dots */}
          {dots.map((d, i) => {
            const index = i + (dots === touchDots ? 0 : touchDots.length);
            const isActive = activePool === d.id;
            const isDimmed = activePool != null && !isActive;
            const untouched = d.row.touches === 0;
            const label =
              d.row.recoveryRate === null
                ? `${d.row.name}: ${fmtPct(d.row.touchRate, 2)} touched (${d.row.touches} of ${d.row.windows} windows), no 10% touch`
                : `${d.row.name}: ${fmtPct(d.row.touchRate, 2)} touched (${d.row.touches}/${d.row.windows}), ${fmtPct(d.row.recoveryRate, 2)} recovered (${d.row.recoveries}/${d.row.touches})`;
            return (
              <g
                key={d.id}
                className="study-dot"
                style={{ "--delay": `${d.x}ms` } as React.CSSProperties}
                tabIndex={tabStop === index ? 0 : -1}
                role="button"
                aria-label={label}
                aria-pressed={pinnedPool === d.id}
                onMouseEnter={() => setHoveredPool(d.id)}
                onMouseLeave={() => setHoveredPool((cur) => (cur === d.id ? null : cur))}
                onFocus={() => { setTabStop(index); setHoveredPool(null); setFocused(d.id); }}
                onBlur={() => setFocused(null)}
                onClick={(e) => { e.currentTarget.focus(); togglePin(d.id); }}
                onKeyDown={(e) => {
                  const dots = strips.current?.querySelectorAll<SVGGElement>(".study-dot");
                  if (dots && ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) {
                    e.preventDefault();
                    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
                    const next = e.key === "Home" ? 0 : e.key === "End" ? dots.length - 1 : (index + delta + dots.length) % dots.length;
                    dots[next].focus();
                  } else if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    togglePin(d.id);
                  } else if (e.key === "Escape") {
                    setPinnedPool(null);
                    setHoveredPool(null);
                  }
                }}
              >
                <title>{label}</title>
                <circle cx={d.x} cy={d.y} r={RADIUS + 5} fill="transparent" />
                {isActive ? (
                  <circle cx={d.x} cy={d.y} r={RADIUS + 3} fill="none" stroke="var(--text)" strokeWidth="1.6" />
                ) : null}
                <circle
                  cx={d.x}
                  cy={d.y}
                  r={isActive ? RADIUS + 0.8 : RADIUS}
                  fill={untouched ? "var(--surface)" : accentVar}
                  fillOpacity={isDimmed ? 0.32 : untouched ? 1 : 0.88}
                  stroke={isActive ? "var(--text)" : untouched ? "var(--border-strong)" : "var(--surface)"}
                  strokeWidth={isActive ? 1.6 : untouched ? 1.5 : 1.1}
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="study-strip-wrap stack">
      <div className="study-strips" ref={strips}>
        {renderStrip({
          title: `Windows touching a 10% stop · ${study.pools} pools`,
          subtitle: `Spread ${fmtPct(stats.touch.min)}–${fmtPct(stats.touch.max)} (${stats.untouchedPools} pools at 0%)`,
          medianLabel: study.touchRate,
          summary: stats.touch,
          maxValue: touchMax,
          ticks: touchTicks,
          dots: touchDots,
          accentVar: "var(--accent)",
          ariaLabel: `Dot plot of 10% stop touch rates across ${study.pools} Solana pools. Median ${study.touchRate}, spread ${fmtPct(stats.touch.min)} to ${fmtPct(stats.touch.max)}.`,
        })}
        {renderStrip({
          title: `Touched windows closing back above · ${study.touchedPools} pools`,
          subtitle: `Spread ${fmtPct(stats.recovery.min)}–${fmtPct(stats.recovery.max)} (pools with ≥1 touch)`,
          medianLabel: study.recoveryRate,
          summary: stats.recovery,
          maxValue: 1,
          ticks: recoveryTicks,
          dots: recoveryDots,
          accentVar: "var(--up)",
          ariaLabel: `Dot plot of post-touch recovery rates across the ${study.touchedPools} touched Solana pools. Median ${study.recoveryRate}, spread ${fmtPct(stats.recovery.min)} to ${fmtPct(stats.recovery.max)}.`,
        })}
      </div>

      <div className="study-inspector">
        {activeRow ? (
          <div className="study-inspector-active">
            <strong>{activeRow.name}</strong>
            <span className="num">
              {fmtPct(activeRow.touchRate, 2)} touched ({activeRow.touches}/{activeRow.windows})
            </span>
            <span className="num">
              {activeRow.recoveryRate === null
                ? "No 10% touch in window"
                : `${fmtPct(activeRow.recoveryRate, 2)} closed above (${activeRow.recoveries}/${activeRow.touches})`}
            </span>
            {pinnedPool ? (
              <button type="button" className="chart-action-btn" onClick={() => { setPinnedPool(null); setHoveredPool(null); }}>
                Clear
              </button>
            ) : null}
          </div>
        ) : (
          <div className="study-inspector-idle">
            <span>Each dot is one pool. Hover, tap or use the arrow keys to compare a pool across both strips.</span>
            <span className="study-strip-legend">
              <span><i className="study-swatch-iqr" />Middle 50%</span>
              <span><i className="study-swatch-zero" />0% touch ({stats.untouchedPools})</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
