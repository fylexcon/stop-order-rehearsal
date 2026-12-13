"use client";

import { useEffect, useState } from "react";
import { compareStop, outputs } from "@/lib/quote.mjs";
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

export function ExitQuote({ mint, stop }: { mint: string; stop: number }) {
  const [size, setSize] = useState("100");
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

  return (
    <section className="card stack" aria-label="Jupiter exit estimate">
      <div className="result-caption">
        <strong>What would it cost to exit today?</strong>
        <span className="tag modelled">Jupiter</span>
      </div>
      <div className="quote-controls">
        <label className="field">
          Position value at stop (USD)
          <input type="number" min="0" step="any" inputMode="decimal" value={size}
            onChange={e => { setResult(null); setSize(e.target.value); }} />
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
        {!valid ? "Enter a positive USD value." : !result ? "Checking Jupiter routes…" : "error" in result ? result.error : (
          <>
            <div className="metrics">
              <div className="metric"><div className="k">Tokens sold</div><div className="v">{units(result.tokens)}</div></div>
              <div className="metric"><div className="k">Expected out</div><div className="v">{units(result.out)} {output}</div></div>
              <div className="metric"><div className="k">Price impact</div><div className="v">{pct(result.impact)}</div></div>
            </div>
            <div>
              {result.fill != null && <>At {price(result.fill)} per token, that’s </>}
              {compareStop(result.fill, stop)}
              <div className="hint">Route venues · {result.venues.join(", ") || "Not reported"} · {utc(result.quotedAt / 1000)}</div>
            </div>
          </>
        )}
      </div>
      <div className="hint">
        Today’s route can use other pools. The difference from your {price(stop)} stop includes market moves.
        Estimate only, before network costs. Quotes are cached for 30 seconds. No order is placed.
      </div>
    </section>
  );
}
