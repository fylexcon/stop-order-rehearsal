"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatTimeTick } from "./chart-inspector.mjs";

type Props = {
  children: ReactNode;
  start: number;
  end: number;
  event: number | null;
  interval: number;
  measure: string | null;
};

// All moving parts use the same market clock. Hold briefly on the trigger
// candle so even a one-candle wick can be inspected before the close.
export function Playback({ children, start, end, event, interval, measure }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLTimeElement>(null);
  const [take, setTake] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stop = useRef<() => void>(() => {});
  useEffect(() => {
    const node = root.current;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    if (!node || preference.matches || !node.animate) return;
    const span = end - start;
    const fraction = event == null ? 1 : Math.max(0, Math.min(1, (event - start) / span));
    const speed = take ? 1 : .44;
    const sweep = 3300 * speed;
    const hold = event == null ? 0 : 1000 * speed;
    const hit = sweep * fraction;
    const duration = sweep + hold;
    const animations: Animation[] = [];
    function animate(selector: string, frames: Keyframe[], duration: number, delay = 0) {
      node?.querySelectorAll(selector).forEach(el => {
        animations.push(el.animate(frames, { duration, delay, fill: "both" }));
      });
    }
    const positions = [
      { scale: 0, offset: 0 },
      { scale: fraction, offset: hit / duration },
      { scale: fraction, offset: (hit + hold) / duration },
      { scale: 1, offset: 1 },
    ];
    animate(".trace-clip, .transport-progress", positions.map(({ scale, offset }) =>
      ({ transform: `scaleX(${scale})`, offset })), duration);
    animate(".chart-wick, .chart-gap-connector", [
      { transform: "scaleY(0.08)", opacity: .25 }, { transform: "scaleY(1)", opacity: 1 }
    ], 300 * speed, hit);
    animate(".chart-sell-dot", [
      { transform: "translateY(-26px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }
    ], 270 * speed, hit + 180 * speed);
    animate(".chart-sell-ring", [
      { transform: "scale(1)", opacity: 0 },
      { transform: "scale(1.1)", opacity: .9, offset: .05 },
      { transform: "scale(3.5)", opacity: 0 }
    ], 780 * speed, hit + 420 * speed);
    animate(".sell-caption", [
      { transform: "translateY(-3px)", opacity: .7 }, { transform: "none", opacity: 1 }
    ], 270 * speed, hit);
    animate(".gap-measure", [
      { transform: "translateY(-4px)", opacity: .55 }, { transform: "translateY(0)", opacity: 1 }
    ], 380 * speed, hit + 400 * speed);
    const bracket = node.closest("figure")?.querySelector("[data-measure]");
    if (bracket) animations.push(bracket.animate([
      { transform: "translateY(-4px)", opacity: .65 }, { transform: "none", opacity: 1 }
    ], { delay: hit + 400 * speed, duration: 410 * speed, fill: "both" }));
    const badge = node.closest("figure, .replay-result-chart, .shared-replay, .sample-card")?.querySelector(".badge");
    if (take && badge) animations.push(badge.animate([
      { transform: "scale(1)" }, { transform: "scale(1.1) rotate(-3deg)" }, { transform: "none" }
    ], { duration: 340, delay: duration - 350 }));
    const began = performance.now();
    let frame = 0;
    const finish = () => {
      animations.forEach(a => a.cancel());
      cancelAnimationFrame(frame);
      if (clock.current) clock.current.textContent = formatTimeTick(end, false);
      setPlaying(false);
    };
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - began);
      if (elapsed >= duration) return finish();
      const progress = (elapsed - Math.min(hold, Math.max(0, elapsed - hit))) / sweep;
      const time = event != null && elapsed >= hit && elapsed < hit + hold
        ? event
        : start + Math.floor(progress * span / interval) * interval;
      const label = formatTimeTick(time, false);
      if (clock.current && clock.current.textContent !== label) clock.current.textContent = label;
      frame = requestAnimationFrame(tick);
    };
    stop.current = finish;
    setPlaying(true);
    frame = requestAnimationFrame(tick);
    preference.addEventListener("change", finish);
    return () => {
      preference.removeEventListener("change", finish);
      finish();
    };
  }, [start, end, event, interval, take]);

  return (
    <div className="playback" ref={root}>
      {children}
      <div className="transport">
        <button type="button" className="play-button" onClick={() => playing ? stop.current() : setTake(t => t + 1)}>
          <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
            <path fill="currentColor" d={playing ? "M2 2h10v10H2Z" : "M2 1l11 6-11 6Z"} />
          </svg>
          {playing ? "Skip to end" : "Play rehearsal"}
        </button>
        <div className="transport-track" aria-hidden="true"><div className="transport-progress" /></div>
        <time ref={clock}>{formatTimeTick(end, false)}</time>
        <span>UTC</span>
      </div>
      {measure && <div className="gap-measure"><i aria-hidden="true" />{measure}</div>}
    </div>
  );
}
