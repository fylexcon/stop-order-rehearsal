"use client";

import { useEffect, useRef } from "react";

// Leave the server value and the accessible name intact until the count is on screen.
export function Count({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    const match = value.match(/^([\d,]+)(\.\d+)?(%| bps)?$/);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (!node || !match || motion.matches || !window.IntersectionObserver) return;
    const number = Number((match[1] + (match[2] || "")).replaceAll(",", ""));
    const digits = match[2] ? match[2].length - 1 : 0;
    const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      function step(now: number) {
        const fraction = Math.min(1, Math.max(0, (now - start) / 580));
        if (!node) return;
        if (fraction === 1 || motion.matches) {
          node.textContent = value;
          return;
        }
        node.textContent = fmt.format(number * (1 - (1 - fraction) ** 3)) + (match?.[3] ?? "");
        frame = requestAnimationFrame(step);
      }
      frame = requestAnimationFrame(step);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      node.textContent = value;
    };
  }, [value]);
  return <span className="counter"><span className="sr-only">{value}</span><span aria-hidden="true" ref={ref}>{value}</span></span>;
}
