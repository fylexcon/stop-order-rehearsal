"use client";

import { useEffect, useState } from "react";
import { compareStop, describeImpact, outputs } from "@/lib/quote.mjs";
import { pct, price, utc } from "./format";

type Quote = {
  tokens: number;
  out: number;
  fill: number | null;
  impact: number | null;
  venues: string[];
  quotedAt: number;
};

const units = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 10 });

export function ExitQuote({
  mint,
  stop,
  size: controlledSize,
  onSizeChange,
}: {
  mint: string;
  stop: number;
  size?: string;
  onSizeChange?: (value: string) => void;
}) {
  const [localSize, setLocalSize] = useState(controlledSize ?? "100");
  const size = controlledSize ?? localSize;
  const updateSize = (value: string) => {
    setResult(null);
    if (onSizeChange) onSizeChange(value);
    else setLocalSize(value);
  };
  const [output, setOutput] = useState(mint === outputs.USDC.mint ? "SOL" : "USDC");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Quote | { error: string } | null>(null);
  const valid = Number(size) > 0 && Number.isFinite(Number(size));

  useEffect(() => {
    setResult(null);
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ mint, size, stop: String(stop), output });
      try {
        const res = await fetch(`/api/quote?${params}`, { signal: controller.signal });
        const data = await res.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setResult({ error: "Could not load a quote. Try again shortly." });
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mint, stop, size, output, valid, refresh]);

  const impactCue = result && !("error" in result) ? describeImpact(result.impact) : null;

  return (
    <aside className="live-quote-section" aria-labelledby="live-quote-title">
      <div className="live-quote-panel stack">
        <div className="live-quote-header">
          <div className="live-quote-kicker-row">
            <span className="live-quote-kicker">
              <span className="live-dot" aria-hidden="true" />
              Live quote today · Not part of historical replay
            </span>
            <span className="tag live">Live · Jupiter</span>
          </div>
          <h3 id="live-quote-title">Today’s live exit quote</h3>
          <p className="hint">
            A read-only Jupiter swap quote for selling this token right now. Separate from the historical replay above — it reflects today’s live price and liquidity, not the replayed window.
          </p>
        </div>
        <div className="quote-controls">
          <label className="field">
            Position value at stop (USD)
            <input type="number" min="0" step="any" inputMode="decimal" value={size}
              onChange={e => updateSize(e.target.value)} />
          </label>
          <label className="field">
            Receive
            <select value={output} onChange={e => { setResult(null); setOutput(e.target.value); }}>
              {Object.entries(outputs).map(([name, token]) => token.mint !== mint && <option key={name}>{name}</option>)}
            </select>
          </label>
          <button type="button" className="btn" disabled={!valid || !result} onClick={() => setRefresh(n => n + 1)}>Refresh quote</button>
        </div>
        <div role="status" className="stack" aria-atomic="true">
          {!valid ? "Enter a positive USD value." : !result ? "Checking today’s Jupiter routes…" : "error" in result ? result.error : (
            <>
              <div className="metrics">
                <div className="metric"><div className="k">Tokens sold</div><div className="v">{units(result.tokens)}</div></div>
                <div className="metric"><div className="k">Expected out</div><div className="v">{units(result.out)} {output}</div></div>
                <div className="metric">
                  <div className="k">Price impact</div>
                  <div className="v">{pct(result.impact)}</div>
                  {impactCue ? <div className="hint">{impactCue}</div> : null}
                </div>
              </div>
              <div>
                {result.fill != null && <>At {price(result.fill)} per token today, that’s </>}
                {compareStop(result.fill, stop)}
                <div className="hint">Route venues · {result.venues.join(", ") || "Not reported"} · Quoted {utc(result.quotedAt / 1000)}</div>
              </div>
            </>
          )}
        </div>
        <p className="impact-note">
          <strong>Price impact sign:</strong> a <strong>negative</strong> value (e.g. -0.44%) means you receive less than Jupiter’s reference price (the normal price impact cost of your trade size); a <strong>positive (+)</strong> value means the quoted route beats that reference price (rare, e.g. from RFQ quotes or a stale reference price).
        </p>
        <div className="hint">
          Today’s route can use different pools than the replayed pool, and the comparison to your {price(stop)} stop includes market moves since that window.
          Estimate only, before network costs. Quotes are cached for 30 seconds. No wallet is connected and no order is placed.
        </div>
      </div>
    </aside>
  );
}
