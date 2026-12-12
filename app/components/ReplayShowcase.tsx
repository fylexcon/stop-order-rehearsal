"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { PoweredBy } from "./site";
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
  size: number | null;
  gap: number | null;
};

export function ReplayShowcase({ examples }: { examples: Example[] }) {
  const [selected, setSelected] = useState(0);
  const example = examples[selected];
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
            <div className={`hero-copy ${styles.copy}`}>
              <p className="eyebrow">Solana stop-loss replay</p>
              <h1>Look below <em>your&nbsp;stop.</em></h1>
              <p className="lead">
                Replay a stop-loss against real Solana trades. Find the first sell, see the gap, and check whether price recovered.
              </p>
              <div className="hero-actions">
                <Link className="btn primary" href={example.href}>
                  Replay {example.token} <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-link" href="#examples">
                  Compare examples <span aria-hidden="true">↗</span>
                </Link>
              </div>
              <div className="hero-attribution">
                <span>Read-only · No wallet needed</span><PoweredBy />
              </div>
            </div>
          <figure className={`hero-chart ${styles.sheet}`}>
            <div className={styles.head}>
              <div className={styles.switcher} role="group" aria-label="Recorded market">
                {examples.map(({ token }, i) => (
                  <button key={token} type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>
                    {token}
                  </button>
                ))}
              </div>
              <span className={`badge ${example.verdict}`}>{example.verdict.replace(/_/g, " ")}</span>
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className={styles.readout}>
                <strong key={example.token} data-countup>{bps(example.gap)}</strong>
                <span>First sell below<br />the stop</span>
              </div>
              <div key={example.href}>{example.plot}</div>
            </div>
            <div className="legend replay-legend">
              <span><i className="legend-entry" />Entry</span>
              <span><i className="legend-stop" />Stop</span>
              <span><i className="legend-sell" />First sell</span>
            </div>
            <figcaption className={styles.caption}>
              <span>{example.token} / SOL · {utc(example.time).slice(0, 10)} · 15m closes (UTC)</span>
              <Link className="text-link" href={example.href}>Inspect trades ↗</Link>
            </figcaption>
          </figure>
        </div>
      </section>
      <dl className="wrap replay-snapshot" aria-label={`${example.token} replay metrics`} key={example.href}>
        <div data-reveal><dt>Stop price</dt><dd data-countup>{price(example.stop)}</dd></div>
        <div data-reveal><dt>First sell price</dt><dd data-countup>{price(example.sell)}</dd></div>
        <div data-reveal><dt>First sell size</dt><dd data-countup>{usd(example.size)}</dd></div>
      </dl>
    </>
  );
}
