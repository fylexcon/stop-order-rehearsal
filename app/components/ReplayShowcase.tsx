"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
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

export function ReplayShowcase({ examples, hasDemo = false }: { examples: Example[]; hasDemo?: boolean }) {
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
            <div className={`hero-copy ${styles.copy}`}>
              <p className="eyebrow">Solana stop-loss replay</p>
              <h1>Look below <em>your&nbsp;stop.</em></h1>
              <p className="lead">
                How far below your stop did the first sell land? Replay recorded Solana trades and see whether the price recovered.
              </p>
              <div className="hero-actions">
                <Link className="btn primary" href={example.href}>
                  Replay {example.token} <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-link" href="#examples">
                  Compare replays <span aria-hidden="true">↗</span>
                </Link>
                {hasDemo && (
                  <a className="text-link" href="#demo">
                    Watch the demo <span aria-hidden="true">↓</span>
                  </a>
                )}
              </div>
              <div className="hero-attribution">
                <span>Read-only · No wallet needed</span><PoweredBy />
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
              <span className={`badge ${example.verdict}`}>{example.verdict.replace(/_/g, " ")}</span>
            </div>
            <div className="sr-only" role="status" aria-atomic="true">
              {example.token}, {example.verdict.replace(/_/g, " ")}. Stop {price(example.stop)}.
              First sell at or below the stop, {price(example.sell)}. Gap {bps(example.gap)}.
            </div>
            <div>
              <div className={styles.readout}>
                <strong>{bps(example.gap)}</strong>
                <span>First qualifying sell<br />
                  {example.gap != null && `${(example.gap / 100).toFixed(2)}% below stop`}
                </span>
              </div>
              <div key={example.href}>{example.plot}</div>
            </div>
            <div className="legend replay-legend">
              <span><i className="legend-entry" />Entry</span>
              <span><i className="legend-stop" />Stop</span>
              <span><i className="legend-sell" />First sell</span>
            </div>
            <figcaption className={styles.caption}>
              <span>{example.token} / SOL · {utc(example.time).slice(0, 10)} · 15m closes · USD (UTC)</span>
              <Link className="text-link" href={example.href}>Inspect {example.token} trades <span aria-hidden="true">↗</span></Link>
            </figcaption>
          </figure>
        </div>
      </section>
      <dl className="wrap replay-snapshot" aria-label={`${example.token} replay metrics`} key={example.href}>
        <div data-reveal><dt>Stop price</dt><dd>{price(example.stop)}</dd></div>
        <div data-reveal><dt>First sell price</dt><dd>{price(example.sell)}</dd></div>
        <div data-reveal><dt>First sell size</dt><dd>{usd(example.size)}</dd></div>
      </dl>
    </>
  );
}
