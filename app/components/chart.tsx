"use client";

// Candlestick & trace chart in plain SVG.
// Draws entry, stop, first-sell marker/range, missing-candle gaps, and (when interactive)
// a responsive candle inspector with pointer, tap/drag, and keyboard arrow navigation.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { shortfallRangeText, shortfallText } from "@/lib/replay.mjs";
import { Playback } from "./playback";
import { price, bps, usd } from "./format";
import {
  buildChartGeometry,
  describeCandleRelation,
  findTriggerCandleIndex,
  formatAxisPrice,
  formatCandleUtcRange,
  formatGapUtcRange,
  formatTimeTick,
  formatUtcClock,
  getDefaultCandleIndex,
  inspectAtSvgX,
  resolveAxisLabelPositions,
  stepCandleKeyboard,
} from "./chart-inspector.mjs";

export type ChartCandle = [number, number, number, number, number, number];

export type ChartTriggerRef = {
  candleStart: number;
  candleOpen: number;
  candleLow: number;
  openGapBps: number;
  lowGapBps: number;
};

export type ChartPrintTie = {
  count: number;
  gapBpsMin: number;
  gapBpsMax: number;
  priceMin: number;
  priceMax: number;
};

export type ChartPrintRef = {
  t: number;
  slot?: number | null;
  side: string;
  price: number | null;
  usd: number | null;
  tx: string | null;
  gapBps: number | null;
  tie: ChartPrintTie | null;
};

type Inspection =
  | { kind: "none" }
  | { kind: "candle"; index: number; candle: ChartCandle }
  | { kind: "gap"; from: number; to: number; cursorT: number };

type InspectorState = {
  key: string;
  hover: Inspection;
  pinned: Inspection;
  mode: "idle" | "hover" | "pin" | "keyboard";
};

const NONE: Inspection = { kind: "none" };

export function ReplayChart({
  candles,
  stop,
  entry,
  printT,
  printPrice,
  print,
  trigger,
  verdict,
  positionUsd = null,
  interval = 900,
  variant = "candles",
  interactive = false,
  resetKey,
}: {
  candles: ChartCandle[];
  stop: number | null;
  entry?: number | null;
  printT?: number | null;
  printPrice?: number | null;
  print?: ChartPrintRef | null;
  trigger?: ChartTriggerRef | null;
  verdict?: string;
  positionUsd?: number | null;
  interval?: number;
  variant?: "candles" | "trace";
  interactive?: boolean;
  resetKey?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `trace-clip-${uid}`;
  const gapPatternId = `gap-hatch-${uid}`;
  const helpId = `chart-kbd-help-${uid}`;

  const svgRef = useRef<SVGSVGElement | null>(null);
  // Keep the SVG scale close to one CSS pixel per unit on narrow screens.
  const [chartWidth, setChartWidth] = useState(760);
  const hasCandles = candles.length > 0;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(([entry]) => {
      setChartWidth(Math.max(250, Math.min(760, Math.round(entry.contentRect.width))));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasCandles, variant]);
  const compact = chartWidth < 480;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchDragRef = useRef<{ pointerId: number; startX: number; startY: number; dragging: boolean } | null>(null);

  const effectiveKey =
    resetKey ??
    `${candles.length}-${candles[0]?.[0] ?? 0}-${candles[candles.length - 1]?.[0] ?? 0}-${stop ?? ""}-${entry ?? ""}-${trigger?.candleStart ?? ""}-${print?.t ?? printT ?? ""}`;

  const [inspector, setInspector] = useState<InspectorState>({
    key: effectiveKey,
    hover: NONE,
    pinned: NONE,
    mode: "idle",
  });

  // Synchronously drop stale inspection state when the replay/example changes.
  const activeState: InspectorState =
    inspector.key === effectiveKey ? inspector : { key: effectiveKey, hover: NONE, pinned: NONE, mode: "idle" };

  const effectivePrintT = print?.t ?? printT ?? null;
  const effectivePrintPrice = print?.price ?? printPrice ?? null;
  const effectivePrintTie = print?.tie ?? null;
  const triggerStart = trigger?.candleStart ?? null;

  const triggerIdx = useMemo(() => findTriggerCandleIndex(candles, triggerStart), [candles, triggerStart]);
  const defaultIdx = useMemo(() => getDefaultCandleIndex(candles, triggerStart), [candles, triggerStart]);

  const geo = useMemo(() => {
    if (!candles.length || variant === "trace") return null;
    return buildChartGeometry(candles, {
      stop,
      entry,
      printPrice: effectivePrintPrice,
      printTie: effectivePrintTie,
      interval,
      width: chartWidth,
      height: compact ? 220 : interactive ? 316 : 300,
      padL: 10,
      padR: compact ? 80 : 96,
      padT: 16,
      padB: 28,
    });
  }, [candles, variant, stop, entry, effectivePrintPrice, effectivePrintTie, interval, interactive, chartWidth, compact]);

  if (!candles.length) return <p className="notice">No candles were returned for this window. Try another time or a recorded replay.</p>;

  const start = candles[0][0];
  const end = candles[candles.length - 1][0] + interval;
  const event = effectivePrintT ?? (triggerStart == null ? null : triggerStart + interval / 2);
  const amount = shortfallText(print?.gapBps, positionUsd);
  const measure = print?.gapBps != null && !effectivePrintTie
    ? `${bps(print.gapBps)} below stop${amount ? " · " + amount : ""}`
    : null;
  const play = { start, end, event, interval, measure };
  const seriesId = `series-${uid}`;

  // Draw completed observations only. A blank interval has no trade-derived price.
  if (variant === "trace") {
    const W = chartWidth;
    const H = compact ? 206 : 244;
    const padL = 8;
    const padR = compact ? 72 : 86;
    const padT = 26;
    const padB = 26;
    const values = candles.flatMap((c) => [c[2], c[3]]);
    if (stop) values.push(stop);
    if (entry) values.push(entry);
    if (effectivePrintPrice) values.push(effectivePrintPrice);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const span = hi - lo || hi * 0.01 || 1;
    lo -= span * 0.11;
    hi += span * 0.06;
    const t0 = candles[0][0];
    const t1 = candles[candles.length - 1][0] + interval;
    const x = (t: number) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
    const y = (p: number) => padT + (1 - (p - lo) / (hi - lo)) * (H - padT - padB);
    const fmt = (p: number) => (p >= 1 ? p.toFixed(3) : p.toPrecision(4));
    const ticks = (compact ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => t0 + f * (t1 - t0));
    const hhmm = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
    const segments: {start: number; end: number; time: number; path: string; close: number}[] = [];
    for (const [time, , , , close] of candles) {
      const end = x(time + interval);
      const prev = segments.at(-1);
      if (!prev || prev.time + interval !== time) {
        segments.push({start: end, end, time, path: `M${end} ${y(close)}`, close});
      } else {
        prev.path += ` L${end} ${y(close)}`;
        prev.end = end;
        prev.time = time;
        prev.close = close;
      }
    }
    const entryY = entry ? y(entry) : 0;
    const stopY = stop ? y(stop) : 0;
    // The two lines in each rail label need space even on the tight Chadmas stop.
    const labelOffset = stop && entry ? Math.max(0, 36 - Math.abs(stopY - entryY)) / 2 : 0;

    return (
      <Playback {...play} measure={null}>
      <svg ref={svgRef} className="chart chart-trace" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`15-minute closes, entry ${price(entry)}, stop ${price(stop)}, trigger wick and first sell ${price(effectivePrintPrice)}`}>
        {[0.2, 0.4, 0.6, 0.8].map((fraction) => {
          const level = padT + (H - padT - padB) * fraction;
          return <line key={fraction} x1={padL} x2={W - padR} y1={level} y2={level} stroke="var(--border)" />;
        })}
        {ticks.map((t, k) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={padT} y2={H - padB} stroke="var(--border)" strokeWidth="1" />
            <text x={x(t)} y={H - 8} fill="var(--muted)" fontSize={compact ? 11 : 12} textAnchor={k === 0 ? "start" : k === ticks.length - 1 ? "end" : "middle"} fontFamily="var(--mono)">
              {hhmm(t)}
            </text>
          </g>
        ))}
        <defs>
          <pattern id={gapPatternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--text)" strokeOpacity=".16" />
          </pattern>
          <clipPath id={clipId}>
            <rect className="trace-clip" x={padL} y="0" width={W - padR - padL} height={H} />
          </clipPath>
          <g id={seriesId}>
            {segments.map(({start, end, path, close}) => (
              <g key={start}>
                <path d={`${path} V${H - padB} H${start} Z`} fill={`url(#${gapPatternId})`} />
                <path d={path} fill="none" stroke="var(--text)" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <circle cx={end} cy={y(close)} r={3} fill="var(--text)" />
              </g>
            ))}
          </g>
        </defs>
        <rect x={padL} y={stopY} width={W - padL - padR} height={H - padB - stopY} fill="var(--accent)" opacity=".07" />
        <use href={`#${seriesId}`} opacity=".2" />
        <use href={`#${seriesId}`} clipPath={`url(#${clipId})`} />
        {entry ? (
          <g className="chart-entry">
            <line x1={padL} x2={W - padR} y1={y(entry)} y2={y(entry)} stroke="var(--entry)" strokeDasharray="4 4" />
            <text x={W - padR + 6} y={entryY - 5 - labelOffset} fill="var(--entry)" fontSize="10" fontWeight="700">ENTRY</text>
            <text x={W - padR + 6} y={entryY + 9 - labelOffset} fill="var(--entry)" fontSize={compact ? 11 : 12} fontFamily="var(--mono)">
              {fmt(entry)}
            </text>
          </g>
        ) : null}
        {stop ? (
          <g className="chart-stop">
            <line x1={padL} x2={W - padR} y1={y(stop)} y2={y(stop)} stroke="var(--accent)" strokeWidth="1.5" />
            <text x={W - padR + 6} y={stopY - 5 + labelOffset} fill="var(--accent)" fontSize="10" fontWeight="700">STOP</text>
            <text x={W - padR + 6} y={stopY + 9 + labelOffset} fill="var(--accent)" fontSize={compact ? 11 : 12} fontFamily="var(--mono)">
              {fmt(stop)}
            </text>
          </g>
        ) : null}
        {effectivePrintT && effectivePrintPrice ? (
          <g className="chart-first-sell">
            {trigger && <line className="chart-wick" x1={x(trigger.candleStart + interval / 2)} x2={x(trigger.candleStart + interval / 2)} y1={y(trigger.candleOpen)} y2={y(trigger.candleLow)} stroke="var(--accent)" strokeWidth="2.5" />}
            <g className="sell-caption">
              <text x={x(effectivePrintT)} y={14} textAnchor="middle" fontSize={compact ? 11 : 12} fontWeight="bold" fontFamily="var(--mono)" fill="var(--accent)">
                {compact ? "SELL" : "FIRST SELL"} {hhmm(effectivePrintT)}
              </text>
              <path d={`M${x(effectivePrintT) - 4} 18h8l-4 5Z`} fill="var(--accent)" />
            </g>
            <line className="chart-sell-guide" x1={x(effectivePrintT)} x2={x(effectivePrintT)} y1={padT} y2={H - padB} stroke="var(--accent)" strokeOpacity=".35" strokeDasharray="3 5" />
            <circle className="chart-sell-ring" cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
            <g className="chart-sell-dot">
              <circle cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="6" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" />
              <circle cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="2" fill="var(--surface)" />
            </g>
          </g>
        ) : null}
      </svg>
      </Playback>
    );
  }

  if (!geo) return null;

  const { width: W, height: H, padL, padR, padT, padB, barW, x, y, priceTicks, timeTicks, gaps } = geo;
  const plotRight = W - padR;
  const plotBottom = H - padB;

  // Determine the currently displayed inspection state (interactive mode only).
  const activeInspection: Inspection = interactive
    ? activeState.hover.kind !== "none"
      ? activeState.hover
      : activeState.pinned
    : NONE;

  const isInteractiveActive = interactive && activeInspection.kind !== "none";
  const isPinned = interactive && activeState.hover.kind === "none" && activeState.pinned.kind !== "none" && activeState.mode === "pin";

  const restingCandle: Inspection =
    defaultIdx >= 0 && candles[defaultIdx]
      ? { kind: "candle", index: defaultIdx, candle: candles[defaultIdx] }
      : NONE;

  const displayView: Inspection = isInteractiveActive ? activeInspection : restingCandle;

  // Resolve right-axis tag vertical positions to prevent overlap on tight stops.
  const axisItems: Array<{ id: string; y: number; priority: number }> = [];
  if (stop != null && Number.isFinite(stop) && stop > 0) {
    axisItems.push({ id: "stop", y: y(stop), priority: 2 });
  }
  if (entry != null && Number.isFinite(entry) && entry > 0) {
    axisItems.push({ id: "entry", y: y(entry), priority: 1 });
  }
  const activeCandleCloseY =
    isInteractiveActive && activeInspection.kind === "candle" ? y(activeInspection.candle[4]) : null;
  if (activeCandleCloseY != null) {
    axisItems.push({ id: "active", y: activeCandleCloseY, priority: 3 });
  }
  const resolvedAxis = resolveAxisLabelPositions(axisItems, padT + 9, plotBottom - 9, 18);
  const stopTagPos = resolvedAxis.get("stop");
  const entryTagPos = resolvedAxis.get("entry");
  const activeTagPos = resolvedAxis.get("active");

  const occupiedYs = [...resolvedAxis.values()].map((p) => p.y);
  const visiblePriceTicks = priceTicks.filter((pt) => occupiedYs.every((oy) => Math.abs(oy - pt.y) >= 16));

  // Pointer coordinate translation.
  const hitFromClientX = (clientX: number, clampToPlot: boolean): Inspection => {
    const svg = svgRef.current;
    if (!svg) return NONE;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return NONE;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    return inspectAtSvgX(candles, interval, geo, svgX, { clampToPlot }) as Inspection;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.pointerType === "mouse") {
      if (e.button !== 0) return;
      const hit = hitFromClientX(e.clientX, false);
      if (hit.kind === "none") return;
      stageRef.current?.focus({ preventScroll: true });
      const samePin =
        (activeState.pinned.kind === "candle" && hit.kind === "candle" && activeState.pinned.index === hit.index) ||
        (activeState.pinned.kind === "gap" && hit.kind === "gap" && activeState.pinned.from === hit.from);
      setInspector({
        key: effectiveKey,
        hover: samePin ? hit : NONE,
        pinned: samePin ? NONE : hit,
        mode: samePin ? "hover" : "pin",
      });
      return;
    }

    // Touch / pen: defer selection to horizontal drag or clean tap so vertical page scroll stays native.
    touchDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.pointerType === "mouse") {
      const hit = hitFromClientX(e.clientX, false);
      setInspector((prev) => {
        const cur = prev.key === effectiveKey ? prev : { key: effectiveKey, hover: NONE, pinned: NONE, mode: "idle" as const };
        if (
          cur.hover.kind === hit.kind &&
          (hit.kind === "none" ||
            (hit.kind === "candle" && cur.hover.kind === "candle" && cur.hover.index === hit.index) ||
            (hit.kind === "gap" && cur.hover.kind === "gap" && cur.hover.from === hit.from && cur.hover.to === hit.to))
        ) {
          return cur;
        }
        return {
          ...cur,
          hover: hit,
          mode: hit.kind !== "none" ? "hover" : cur.pinned.kind !== "none" ? cur.mode : "idle",
        };
      });
      return;
    }

    const drag = touchDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = Math.abs(e.clientX - drag.startX);
    const dy = Math.abs(e.clientY - drag.startY);
    if (!drag.dragging && dx > 6 && dx > dy) {
      drag.dragging = true;
    }
    if (drag.dragging) {
      const hit = hitFromClientX(e.clientX, true);
      if (hit.kind !== "none") {
        setInspector({
          key: effectiveKey,
          hover: NONE,
          pinned: hit,
          mode: "pin",
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.pointerType === "mouse") return;
    const drag = touchDragRef.current;
    touchDragRef.current = null;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = Math.abs(e.clientX - drag.startX);
    const dy = Math.abs(e.clientY - drag.startY);
    if (!drag.dragging && dx < 10 && dy < 10) {
      const hit = hitFromClientX(e.clientX, false);
      if (hit.kind !== "none") {
        setInspector({
          key: effectiveKey,
          hover: NONE,
          pinned: hit,
          mode: "pin",
        });
      }
    }
  };

  const handlePointerCancel = () => {
    touchDragRef.current = null;
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.pointerType !== "mouse") return;
    setInspector((prev) => {
      const cur = prev.key === effectiveKey ? prev : { key: effectiveKey, hover: NONE, pinned: NONE, mode: "idle" as const };
      if (cur.hover.kind === "none") return cur;
      return {
        ...cur,
        hover: NONE,
        mode: cur.pinned.kind !== "none" ? "pin" : "idle",
      };
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;

    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // If currently parked on a gap, step cleanly to the adjacent observed candle.
    const previous = e.key === "ArrowLeft" || e.key === "ArrowDown";
    if (displayView.kind === "gap" && (previous || e.key === "ArrowRight" || e.key === "ArrowUp")) {
      e.preventDefault();
      let targetIdx = -1;
      if (previous) {
        for (let i = candles.length - 1; i >= 0; i--) {
          if (candles[i][0] < displayView.from) {
            targetIdx = i;
            break;
          }
        }
      } else {
        targetIdx = candles.findIndex((c) => c[0] >= displayView.to);
      }
      if (targetIdx >= 0 && candles[targetIdx]) {
        setInspector({
          key: effectiveKey,
          hover: NONE,
          pinned: { kind: "candle", index: targetIdx, candle: candles[targetIdx] },
          mode: "keyboard",
        });
      }
      return;
    }

    const curIdx = displayView.kind === "candle" ? displayView.index : defaultIdx;
    const step = stepCandleKeyboard(curIdx, candles.length, e.key, triggerIdx);
    if (!step) return;
    e.preventDefault();
    if (step.kind === "reset") {
      setInspector({ key: effectiveKey, hover: NONE, pinned: NONE, mode: "idle" });
      return;
    }
    if (step.kind === "candle" && typeof step.index === "number" && candles[step.index]) {
      setInspector({
        key: effectiveKey,
        hover: NONE,
        pinned: { kind: "candle", index: step.index, candle: candles[step.index] },
        mode: "keyboard",
      });
    }
  };

  const jumpToTrigger = () => {
    if (triggerIdx < 0 || !candles[triggerIdx]) return;
    setInspector({
      key: effectiveKey,
      hover: NONE,
      pinned: { kind: "candle", index: triggerIdx, candle: candles[triggerIdx] },
      mode: "pin",
    });
    stageRef.current?.focus({ preventScroll: true });
  };

  const resetInspector = () => {
    setInspector({ key: effectiveKey, hover: NONE, pinned: NONE, mode: "idle" });
    stageRef.current?.focus({ preventScroll: true });
  };

  // Build result-derived trigger / first-sell reference text for the inspector bar.
  const referenceLine = (() => {
    if (displayView.kind === "gap") {
      return "No observed candle returned in this interval. Prices are not interpolated across gaps.";
    }
    const onTrigger = displayView.kind === "candle" && triggerIdx >= 0 && displayView.index === triggerIdx;
    if (onTrigger) {
      if (effectivePrintTie && effectivePrintT != null) {
        const sf = shortfallRangeText(effectivePrintTie.gapBpsMin, effectivePrintTie.gapBpsMax, positionUsd);
        const sfPart = sf ? ` (${sf})` : "";
        return `First sell (${effectivePrintTie.count} tied): ${price(effectivePrintTie.priceMin)}–${price(effectivePrintTie.priceMax)} · ${bps(effectivePrintTie.gapBpsMin)}–${bps(effectivePrintTie.gapBpsMax)}${sfPart} below stop · ${formatUtcClock(effectivePrintT)}`;
      }
      if (effectivePrintPrice != null && effectivePrintT != null) {
        const sizePart = print?.usd != null ? ` · ${usd(print.usd)}` : "";
        const sf = print?.gapBps != null ? shortfallText(print.gapBps, positionUsd) : null;
        const gapPart = print?.gapBps != null ? ` (${bps(print.gapBps)}${sf ? ` · ${sf}` : ""} below stop)` : "";
        return `First sell ≤ stop: ${price(effectivePrintPrice)}${gapPart} · ${formatUtcClock(effectivePrintT)}${sizePart}`;
      }
      if (trigger) {
        const sf = shortfallText(trigger.lowGapBps, positionUsd);
        return `First touch candle · Low ${price(trigger.candleLow)} (${bps(trigger.lowGapBps)} below stop${sf ? ` · up to ${sf} at the low` : ""}) · First sell unconfirmed`;
      }
    }
    if (effectivePrintTie && effectivePrintT != null) {
      return `Replay first sell (${effectivePrintTie.count} tied): ${price(effectivePrintTie.priceMin)}–${price(effectivePrintTie.priceMax)} · ${formatUtcClock(effectivePrintT)}`;
    }
    if (effectivePrintPrice != null && effectivePrintT != null) {
      const sf = print?.gapBps != null ? shortfallText(print.gapBps, positionUsd) : null;
      const gapPart = print?.gapBps != null ? ` · ${bps(print.gapBps)}${sf ? ` (${sf})` : ""} below stop` : "";
      return `Replay first sell: ${price(effectivePrintPrice)}${gapPart} · ${formatUtcClock(effectivePrintT)}`;
    }
    if (verdict === "no_touch" && stop != null) {
      return `Stop ${price(stop)} was never reached in this replay window`;
    }
    if (trigger) {
      return `First touch candle: ${formatCandleUtcRange(trigger.candleStart, interval)} · First sell unconfirmed`;
    }
    return "Observed 15-minute candles · Read-only replay";
  })();

  // The focused slider exposes the same timestamp and prices as the visual inspector.
  const valueText = (() => {
    if (!interactive) return "";
    if (displayView.kind === "gap") {
      return `${formatGapUtcRange(displayView.from, displayView.to)}. No observed candle in this interval.`;
    }
    if (displayView.kind === "candle") {
      const [t, o, h, l, c] = displayView.candle;
      const rel = describeCandleRelation(displayView.candle, { stop, triggerStart });
      return `${formatCandleUtcRange(t, interval)}, ${rel.label}. Open ${price(o)}, High ${price(h)}, Low ${price(l)}, Close ${price(c)}.${rel.code === "trigger" ? " " + referenceLine : ""}`;
    }
    return "";
  })();

  const activeCandleIdx = isInteractiveActive && activeInspection.kind === "candle" ? activeInspection.index : -1;
  const activeGap = isInteractiveActive && activeInspection.kind === "gap" ? activeInspection : null;

  const isOnTrigger = displayView.kind === "candle" && triggerIdx >= 0 && displayView.index === triggerIdx;

  // Crosshair coordinates.
  const crossCandle = activeCandleIdx >= 0 ? candles[activeCandleIdx] : null;
  const crossX = crossCandle
    ? x(crossCandle[0] + interval / 2)
    : activeGap
      ? (x(activeGap.from) + x(activeGap.to)) / 2
      : null;
  const crossTimeLabel = crossCandle
    ? formatTimeTick(crossCandle[0], false)
    : activeGap
      ? formatTimeTick(activeGap.from, false)
      : null;
  const clampedCrossLabelX = crossX != null ? Math.max(padL + 24, Math.min(plotRight - 24, crossX)) : null;

  const svg = (
    <svg
      ref={svgRef}
      className={interactive ? "chart chart-interactive" : "chart"}
      viewBox={`0 0 ${W} ${H}`}
      role={interactive ? "presentation" : "img"}
      aria-hidden={interactive ? true : undefined}
      aria-label={interactive ? undefined : `15-minute candles in USD${entry ? ", entry " + price(entry) : ""}${stop ? ", stop " + price(stop) : ""}${effectivePrintTie ? ", tied first sell range" : effectivePrintPrice ? ", first qualifying sell " + price(effectivePrintPrice) : ""}`}
    >
      <defs>
        <pattern id={gapPatternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--border-strong)" strokeOpacity="0.35" strokeWidth="1" />
        </pattern>
      </defs>

      <defs>
        <clipPath id={clipId}>
          <rect className="trace-clip" x={padL} y="0" width={plotRight - padL} height={H} />
        </clipPath>
      </defs>
      {/* Horizontal price gridlines */}
      {priceTicks.map((pt, idx) => (
        <line
          key={`h-${idx}`}
          x1={padL}
          x2={plotRight}
          y1={pt.y}
          y2={pt.y}
          stroke="var(--border)"
          strokeOpacity="0.65"
          strokeWidth="1"
        />
      ))}

      {/* Vertical UTC time gridlines & X-axis labels */}
      {timeTicks.map((tk) => (
        <g key={`v-${tk.idx}`}>
          <line x1={tk.x} x2={tk.x} y1={padT} y2={plotBottom} stroke="var(--border)" strokeOpacity="0.7" strokeWidth="1" />
          {(!compact || tk.idx % 2 === 0) && (clampedCrossLabelX === null || Math.abs(tk.x - clampedCrossLabelX) > (tk.showDate && !compact ? 96 : 58)) && (
          <text
            className="chart-axis-text"
            x={tk.x}
            y={H - 9}
            fill="var(--muted)"
            fontSize="10"
            textAnchor={tk.idx === 0 ? "start" : tk.idx === timeTicks.length - 1 ? "end" : "middle"}
            fontFamily="var(--mono)"
          >
            {formatTimeTick(tk.t, !compact && tk.showDate)}
          </text>)}
        </g>
      ))}
      <text className="chart-axis-text" x={plotRight + 8} y={H - 9} fill="var(--muted)" fontSize="9.5" fontFamily="var(--mono)">
        UTC
      </text>

      {/* Missing-candle gap bands (explicitly shown, never bridged with invented candles) */}
      {gaps.map((g) => {
        const gx = x(g.from);
        const gw = Math.max(2, x(g.to) - gx);
        const isGapActive = activeGap != null && activeGap.from === g.from && activeGap.to === g.to;
        return (
          <g key={`gap-${g.from}`} className="chart-gap-band">
            <rect
              x={gx}
              y={padT}
              width={gw}
              height={plotBottom - padT}
              fill={`url(#${gapPatternId})`}
              opacity={isGapActive ? 0.95 : 0.65}
            />
            <rect
              x={gx}
              y={padT}
              width={gw}
              height={plotBottom - padT}
              fill="var(--surface-2)"
              fillOpacity={isGapActive ? 0.5 : 0.3}
            />
          </g>
        );
      })}

      {/* Trigger candle subtle column band */}
      {triggerIdx >= 0 && candles[triggerIdx] ? (
        <rect
          className="chart-trigger-band"
          x={x(candles[triggerIdx][0])}
          y={padT}
          width={Math.max(3, x(candles[triggerIdx][0] + interval) - x(candles[triggerIdx][0]))}
          height={plotBottom - padT}
          fill="var(--accent-soft)"
          fillOpacity="0.62"
        />
      ) : null}

      {/* Active inspected candle column tint */}
      {crossCandle ? (
        <rect
          className="chart-active-band"
          x={x(crossCandle[0])}
          y={padT}
          width={Math.max(3, x(crossCandle[0] + interval) - x(crossCandle[0]))}
          height={plotBottom - padT}
          fill="var(--text)"
          fillOpacity="0.06"
        />
      ) : null}

      {/* Observed candlesticks */}
      <defs><g id={seriesId} className="chart-candles">
        {candles.map(([t, o, h, l, c], k) => {
          const up = c >= o;
          const col = up ? "var(--up)" : "var(--down)";
          const cx = x(t + interval / 2);
          const top = y(Math.max(o, c));
          const bot = y(Math.min(o, c));
          const bodyH = Math.max(1.2, bot - top);
          const isInspected = k === activeCandleIdx;
          return (
            <g
              key={t}
              className={isInspected ? "chart-candle chart-candle-active" : "chart-candle"}
            >
              <line x1={cx} x2={cx} y1={y(h)} y2={y(l)} stroke={col} strokeWidth={isInspected ? 1.6 : 1.1} />
              <rect
                x={cx - barW / 2}
                y={top}
                width={barW}
                height={bodyH}
                rx={barW >= 4 ? 0.7 : 0}
                fill={col}
                stroke={isInspected ? "var(--text)" : "none"}
                strokeWidth={isInspected ? 0.9 : 0}
              />
            </g>
          );
        })}
      </g></defs>
      <use href={`#${seriesId}`} opacity=".23" />
      <use href={`#${seriesId}`} clipPath={`url(#${clipId})`} />

      {/* Entry overlay line */}
      {entry != null && Number.isFinite(entry) && entry > 0 ? (
        <g className="chart-entry">
          <line x1={padL} x2={plotRight} y1={y(entry)} y2={y(entry)} stroke="var(--entry)" strokeWidth="1.2" strokeDasharray="4 4" />
        </g>
      ) : null}

      {/* Stop overlay line */}
      {stop != null && Number.isFinite(stop) && stop > 0 ? (
        <g className="chart-stop">
          <line x1={padL} x2={plotRight} y1={y(stop)} y2={y(stop)} stroke="var(--accent)" strokeWidth="1.6" />
        </g>
      ) : null}

      {/* First sell marker (single unambiguous print or tied slot range) */}
      {effectivePrintT != null && effectivePrintPrice != null ? (
        <g className="chart-first-sell">
          <line
            className="chart-sell-guide"
            x1={x(effectivePrintT)}
            x2={x(effectivePrintT)}
            y1={padT}
            y2={plotBottom}
            stroke="var(--accent)"
            strokeOpacity="0.3"
            strokeDasharray="3 4"
          />
          {stop != null && Number.isFinite(stop) ? (
            <line
              className="chart-gap-connector"
              x1={x(effectivePrintT)}
              x2={x(effectivePrintT)}
              y1={y(stop)}
              y2={y(effectivePrintPrice)}
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeOpacity="0.82"
            />
          ) : null}
          <circle className="chart-sell-ring" cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="5.5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
          <g className="chart-sell-dot">
            <circle cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="5" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
            <circle cx={x(effectivePrintT)} cy={y(effectivePrintPrice)} r="1.8" fill="var(--accent)" />
          </g>
        </g>
      ) : effectivePrintT != null && effectivePrintTie != null ? (
        <g className="chart-first-sell">
          <line
            className="chart-sell-guide"
            x1={x(effectivePrintT)}
            x2={x(effectivePrintT)}
            y1={padT}
            y2={plotBottom}
            stroke="var(--accent)"
            strokeOpacity="0.3"
            strokeDasharray="3 4"
          />
          {stop != null && Number.isFinite(stop) ? (
            <line
              x1={x(effectivePrintT)}
              x2={x(effectivePrintT)}
              y1={y(stop)}
              y2={y(effectivePrintTie.priceMax)}
              stroke="var(--accent)"
              strokeWidth="1.5"
              strokeOpacity="0.55"
            />
          ) : null}
          <line
            x1={x(effectivePrintT)}
            x2={x(effectivePrintT)}
            y1={y(effectivePrintTie.priceMax)}
            y2={y(effectivePrintTie.priceMin)}
            stroke="var(--text)"
            strokeWidth="3"
          />
          <line x1={x(effectivePrintT) - 5} x2={x(effectivePrintT) + 5} y1={y(effectivePrintTie.priceMax)} y2={y(effectivePrintTie.priceMax)} stroke="var(--text)" strokeWidth="1.8" />
          <line x1={x(effectivePrintT) - 5} x2={x(effectivePrintT) + 5} y1={y(effectivePrintTie.priceMin)} y2={y(effectivePrintTie.priceMin)} stroke="var(--text)" strokeWidth="1.8" />
        </g>
      ) : null}

      {/* Interactive crosshair */}
      {isInteractiveActive && crossX != null ? (
        <g className="chart-crosshair" pointerEvents="none">
          <line
            x1={crossX}
            x2={crossX}
            y1={padT}
            y2={plotBottom}
            stroke={crossCandle ? "var(--text-soft)" : "var(--muted)"}
            strokeOpacity={crossCandle ? 0.55 : 0.6}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {crossCandle ? (
            <>
              <line
                x1={padL}
                x2={plotRight}
                y1={y(crossCandle[4])}
                y2={y(crossCandle[4])}
                stroke="var(--text-soft)"
                strokeOpacity="0.4"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle cx={crossX} cy={y(crossCandle[4])} r="3" fill="var(--surface)" stroke="var(--text)" strokeWidth="1.6" />
            </>
          ) : null}
          {clampedCrossLabelX != null && crossTimeLabel ? (
            <g transform={`translate(${clampedCrossLabelX}, ${plotBottom + 1})`}>
              <rect x="-24" y="1" width="48" height="17" rx="3.5" fill="var(--text)" />
              <text
                className="chart-axis-pill-text"
                x="0"
                y="13"
                fill="var(--surface)"
                fontSize="10"
                textAnchor="middle"
                fontFamily="var(--mono)"
              >
                {crossTimeLabel}
              </text>
            </g>
          ) : null}
        </g>
      ) : null}

      {/* Right price rail divider and scale ticks */}
      <line x1={plotRight} x2={plotRight} y1={padT} y2={plotBottom} stroke="var(--border)" strokeWidth="1" />
      {visiblePriceTicks.map((pt, idx) => (
        <text
          key={`pt-${idx}`}
          className="chart-axis-text"
          x={plotRight + 8}
          y={pt.y + 3.5}
          fill="var(--muted)"
          fontSize="10"
          fontFamily="var(--mono)"
        >
          {formatAxisPrice(pt.value)}
        </text>
      ))}

      {/* Entry right-axis pill */}
      {entry != null && entryTagPos ? (
        <g className="chart-entry">
          {Math.abs(entryTagPos.y - entryTagPos.rawY) > 1 ? (
            <line x1={plotRight} x2={plotRight + 5} y1={entryTagPos.rawY} y2={entryTagPos.y} stroke="var(--entry)" strokeWidth="1" />
          ) : null}
          <rect
            x={plotRight + 5}
            y={entryTagPos.y - 8.5}
            width={padR - 9}
            height="17"
            rx="3.5"
            fill="var(--surface)"
            stroke="var(--entry)"
            strokeWidth="1"
          />
          <text
            className="chart-axis-pill-text"
            x={plotRight + 10}
            y={entryTagPos.y + 3.5}
            fill="var(--entry)"
            fontSize="10"
            fontFamily="var(--mono)"
          >
            {formatAxisPrice(entry)}
          </text>
        </g>
      ) : null}

      {/* Stop right-axis pill */}
      {stop != null && stopTagPos ? (
        <g className="chart-stop">
          <rect
            x={plotRight + 5}
            y={stopTagPos.y - 8.5}
            width={padR - 9}
            height="17"
            rx="3.5"
            fill="var(--accent)"
          />
          <text
            className="chart-axis-pill-text"
            x={plotRight + 10}
            y={stopTagPos.y + 3.5}
            fill="var(--accent-ink)"
            fontSize="10"
            fontFamily="var(--mono)"
          >
            {formatAxisPrice(stop)}
          </text>
        </g>
      ) : null}

      {/* Active crosshair Close price pill (only on observed candles, never on gaps) */}
      {crossCandle && activeTagPos ? (
        <g className="chart-active-price-pill" pointerEvents="none">
          <rect
            x={plotRight + 5}
            y={activeTagPos.y - 8.5}
            width={padR - 9}
            height="17"
            rx="3.5"
            fill="var(--text)"
          />
          <text
            className="chart-axis-pill-text"
            x={plotRight + 10}
            y={activeTagPos.y + 3.5}
            fill="var(--surface)"
            fontSize="10"
            fontFamily="var(--mono)"
          >
            {formatAxisPrice(crossCandle[4])}
          </text>
        </g>
      ) : null}
    </svg>
  );

  if (!interactive) return <Playback {...play}>{svg}</Playback>;

  const displayCandle = displayView.kind === "candle" ? displayView.candle : null;
  const displayRelation = displayCandle ? describeCandleRelation(displayCandle, { stop, triggerStart }) : null;
  const candleUp = displayCandle ? displayCandle[4] >= displayCandle[1] : null;
  const candleLowTouchedStop = displayCandle != null && stop != null && Number.isFinite(stop) && displayCandle[3] <= stop;

  return (
    <div className="chart-panel">
      <div className="chart-inspector" role="group" aria-label="Candle inspector">
        <div className="chart-inspector-top">
          <span className="chart-inspector-time num">
            {displayCandle
              ? formatCandleUtcRange(displayCandle[0], interval)
              : displayView.kind === "gap"
                ? formatGapUtcRange(displayView.from, displayView.to)
                : "—"}
          </span>
          <div className="chart-inspector-badges">
            {displayRelation ? (
              <span className={`chart-pill chart-pill-${displayRelation.code}`}>{displayRelation.label}</span>
            ) : displayView.kind === "gap" ? (
              <span className="chart-pill chart-pill-gap">No candle · gap</span>
            ) : null}
            {isPinned ? <span className="chart-mode-tag">Pinned</span> : null}
          </div>
          <div className="chart-inspector-actions">
            {triggerIdx >= 0 ? (
              <button
                type="button"
                className="chart-action-btn"
                onClick={jumpToTrigger}
                disabled={isOnTrigger}
                title="Jump to trigger candle (T)"
              >
                Trigger
              </button>
            ) : null}
            <button
              type="button"
              className="chart-action-btn"
              onClick={resetInspector}
              disabled={!isInteractiveActive}
              title="Reset inspector (Esc)"
            >
              Reset
            </button>
          </div>
        </div>

        <dl className="chart-inspector-ohlc" aria-label="Candle OHLC prices">
          <div>
            <dt aria-label="Open">O</dt>
            <dd className="num">{displayCandle ? price(displayCandle[1]) : "—"}</dd>
          </div>
          <div>
            <dt aria-label="High">H</dt>
            <dd className="num">{displayCandle ? price(displayCandle[2]) : "—"}</dd>
          </div>
          <div>
            <dt aria-label="Low">L</dt>
            <dd className={`num${candleLowTouchedStop ? " is-stop-touch" : ""}`}>{displayCandle ? price(displayCandle[3]) : "—"}</dd>
          </div>
          <div>
            <dt aria-label="Close">C</dt>
            <dd className={`num${candleUp === true ? " is-up" : candleUp === false ? " is-down" : ""}`}>
              {displayCandle ? price(displayCandle[4]) : "—"}
            </dd>
          </div>
        </dl>

        <div className={`chart-inspector-ref${displayView.kind === "gap" ? " is-gap" : isOnTrigger ? " is-trigger" : ""}`}>
          {referenceLine}
        </div>
      </div>

      <Playback {...play}>
      <div
        ref={stageRef}
        className="chart-stage"
        tabIndex={0}
        role="slider"
        aria-valuemin={1}
        aria-valuemax={candles.length}
        aria-valuenow={displayView.kind === "candle" ? displayView.index + 1 :
          displayView.kind === "gap" ? candles.findIndex(c => c[0] === displayView.to) + 0.5 : defaultIdx + 1}
        aria-valuetext={valueText}
        aria-label={`Interactive 15-minute candlestick chart with ${candles.length} observed candles`}
        aria-describedby={helpId}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
      >
        {svg}
      </div>

      </Playback>
      <p id={helpId} className="sr-only">
        Use arrow keys to step through observed candles. Home and End select the first and last.
        {triggerIdx >= 0 && " T selects the trigger candle."} Escape resets the inspector.
      </p>
    </div>
  );
}
