"use client";

import { useEffect } from "react";

// Scroll-reveal, count-up and chart start, all added by JS. Without JS, or with
// prefers-reduced-motion, nothing here runs and every element stays as rendered.
//
// - [data-reveal]: hidden (data-motion="pending") only when it is below the fold at load,
//   or added later, then revealed once when it scrolls in, staggered between siblings.
// - [data-countup]: counts from 0 to the rendered text and ends on that exact string.
// - .chart: its draw-in waits (paused) while it is off screen.

const STAGGER_MS = 100;
const COUNT_MS = 1200;

type Num = { prefix: string; suffix: string; value: number; decimals: number; grouped: boolean };

function parseNumber(text: string): Num | null {
  if (/e[+-]?\d/i.test(text)) return null;
  const m = text.match(/-?\d[\d,]*(?:\.\d+)?/);
  if (!m || m.index == null) return null;
  const raw = m[0];
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const dot = raw.indexOf(".");
  return {
    prefix: text.slice(0, m.index),
    suffix: text.slice(m.index + raw.length),
    value,
    decimals: dot === -1 ? 0 : raw.length - dot - 1,
    grouped: raw.includes(","),
  };
}

function formatNumber(n: Num, v: number) {
  return (
    n.prefix +
    v.toLocaleString("en-US", { minimumFractionDigits: n.decimals, maximumFractionDigits: n.decimals, useGrouping: n.grouped }) +
    n.suffix
  );
}

const inView = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.bottom > 0;
};

export function Motion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    // On a first load, count the in-view numbers only if we are still close to first paint;
    // later, the real value has already been on screen and must not jump back to zero.
    const freshLoad = performance.now() - fcp < 800;
    const seen = new WeakSet<Element>();
    const timers = new Set<number>();
    const frames = new Set<number>();

    const finish = (el: HTMLElement) => {
      if (el.dataset.motion !== "in") return;
      el.dataset.motion = "done";
      el.style.removeProperty("--reveal-delay");
    };

    const revealIO = new IntersectionObserver(
      (entries) => {
        const shown = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        const perParent = new Map<Element | null, number>();
        for (const el of shown) {
          revealIO.unobserve(el);
          const i = perParent.get(el.parentElement) ?? 0;
          perParent.set(el.parentElement, i + 1);
          const delay = Math.min(i, 6) * STAGGER_MS;
          el.style.setProperty("--reveal-delay", `${delay}ms`);
          el.dataset.motion = "in";
          const t = window.setTimeout(() => {
            timers.delete(t);
            finish(el);
          }, delay + 1000);
          timers.add(t);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );

    const runCount = (el: HTMLElement, node: Text, n: Num, final: string) => {
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / COUNT_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        node.nodeValue = p < 1 ? formatNumber(n, n.value * eased) : final;
        if (p < 1) {
          const f = requestAnimationFrame(step);
          frames.add(f);
        } else {
          el.style.removeProperty("min-width");
        }
      };
      const f = requestAnimationFrame(step);
      frames.add(f);
    };

    const countIO = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          countIO.unobserve(e.target);
          const el = e.target as HTMLElement;
          const node = el.firstChild as Text;
          const final = el.dataset.countFinal ?? "";
          const n = parseNumber(final);
          if (n) runCount(el, node, n, final);
        }
      },
      { threshold: 0.4 },
    );

    const chartIO = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          chartIO.unobserve(e.target);
          delete (e.target as HTMLElement).dataset.motionChart;
        }
      },
      { threshold: 0.25 },
    );

    const prepCount = (el: HTMLElement, allowInView: boolean) => {
      const node = el.firstChild;
      const final = el.textContent ?? "";
      const n = parseNumber(final);
      // Takes over from the CSS hold that keeps the number blank for its first moment.
      el.style.animation = "none";
      if (!n || !node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1) return;
      if (!allowInView && inView(el)) return;
      // Lock the width to the final value so the count never moves the layout.
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;
      el.dataset.countFinal = final;
      node.nodeValue = formatNumber(n, 0);
      countIO.observe(el);
    };

    const scan = (root: ParentNode, added: boolean) => {
      const pick = (sel: string) => {
        const list = Array.from(root.querySelectorAll<HTMLElement>(sel));
        if (root instanceof Element && root.matches(sel)) list.unshift(root as HTMLElement);
        return list.filter((el) => !seen.has(el) && !el.closest("[data-swap]"));
      };
      for (const el of pick("[data-reveal]")) {
        seen.add(el);
        if (!added && inView(el)) continue;
        el.dataset.motion = "pending";
        revealIO.observe(el);
      }
      for (const el of pick("[data-countup]")) {
        seen.add(el);
        prepCount(el, added || freshLoad);
      }
      for (const el of pick(".chart")) {
        seen.add(el);
        if (inView(el)) continue;
        el.dataset.motionChart = "wait";
        chartIO.observe(el);
      }
    };

    scan(document, false);

    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((node) => {
          if (node instanceof Element) scan(node, true);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      revealIO.disconnect();
      countIO.disconnect();
      chartIO.disconnect();
      timers.forEach((t) => clearTimeout(t));
      frames.forEach((f) => cancelAnimationFrame(f));
    };
  }, []);

  return null;
}
