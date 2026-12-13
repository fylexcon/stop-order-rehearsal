"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { PoweredBy } from "./site";
import { Count } from "./motion";
import { shortfallText } from "@/lib/replay.mjs";
import { bps, price, usd, utc } from "./format";
import styles from "./ReplayShowcase.module.css";

type Example = {
  token: string;
  href: string;
  time: number;
  plot: ReactNode;
  verdict: string;
  stop: number | null;
  sell: number | null;
  gap: number | null;
  size: number | null;
};

export function ReplayShowcase({ examples }: { examples: Example[] }) {
  const [selected, setSelected] = useState(0);
  const example = examples[selected] ?? examples[0];
  if (!example) return null;

  function chooseWithKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const count = examples.length;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index + count - 1) % count; break;
      case "ArrowRight": next = (index + 1) % count; break;
      case "Home": next = 0; break;
      case "End": next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    setSelected(next);
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
  }

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">Stop-loss replay for Solana</p>
              <h1>Rehearse<br />your <em>stop.</em></h1>
              <p className="lead">
                Replay real Solana trades. See how far below your stop the first sell landed and whether the price recovered.
              </p>
              <div className="hero-actions">
                <Link className="btn primary" href={example.href}>
                  Replay {example.token} <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-link" href="/app">
                  Try your own <span aria-hidden="true">↗</span>
                </Link>
              </div>
              <div className="hero-attribution">
                <span>Read-only · No signing</span><PoweredBy />
              </div>
            </div>
          <figure className={`hero-chart ${styles.sheet}`}>
            <div className={styles.head}>
              <div className={styles.switcher} role="group" aria-label="Choose a recorded market">
                {examples.map(({ token }, i) => (
                  <button key={token} type="button" aria-pressed={i === selected} onKeyDown={(event) => chooseWithKeys(event, i)} onClick={() => setSelected(i)}>
                    {token}
                  </button>
                ))}
              </div>
              <span key={example.verdict} className={`badge ${example.verdict}`}>{example.verdict.replace(/_/g, " ")}</span>
            </div>
            <div className="sr-only" role="status" aria-atomic="true">
              {example.token}, {example.verdict.replace(/_/g, " ")}. Stop {price(example.stop)}.
              First sell at or below the stop, {price(example.sell)}. Gap {bps(example.gap)}.
            </div>
            <div key={example.href} className={styles.take}>
              <div className={styles.readout}>
                <div>
                  <span>Gap below stop</span>
                  <strong><Count value={example.gap?.toFixed(1) ?? "—"} /> <small>bps</small></strong>
                </div>
                <div className={styles.cost} data-measure>
                  <span>Shortfall at first sell</span>
                  <b>{shortfallText(example.gap, 1000)}</b>
                </div>
              </div>
              {example.plot}
              <dl className={styles.snapshot}>
                <div><dt>Stop</dt><dd>{price(example.stop)}</dd></div>
                <div><dt>First sell</dt><dd>{price(example.sell)}</dd></div>
                <div><dt>Sell size</dt><dd>{usd(example.size)}</dd></div>
              </dl>
            </div>
            <figcaption className={styles.caption}>
              <span>{utc(example.time).slice(0, 10)} · 15m closes (USD)</span>
              <Link className="text-link" href={example.href}>Inspect trades ↗</Link>
            </figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
