"use client";

import { useCallback, useEffect, useState } from "react";
import { VERDICTS, RULES } from "@/lib/replay.mjs";
import { ReplayChart } from "./chart";
import { price, usd, pct, bps, utc, short } from "./format";

export type Candle = [number, number, number, number, number, number];
export type Result = {
  verdict: keyof typeof VERDICTS;
  reason?: string;
  stop: number;
  entry?: number;
  window?: { from: number; to: number; candles: number; open: number; low: number; close: number };
  trigger?: { candleStart: number; candleOpen: number; candleLow: number; openGapBps: number; lowGapBps: number };
  print?: { t: number; side: string; price: number; usd: number; tx: string; gapBps: number; sideMatched: boolean };
  depth?: { usd: number; sellUsd: number; count: number };
  closesBelow?: number;
  closedBelowAtEnd?: boolean;
  heldReturnPct?: number | null;
  stoppedReturnPct?: number | null;
};
type Payload = {
  source: { kind: "live" | "replay"; id?: string; capturedAt?: string; fetchedAt?: string };
  pool: { address: string; name: string; dex: string | null; reserveUsd: number | null } | null;
  mint: string;
  candles: Candle[];
  result?: Result;
  tradeSample: { count: number; complete: boolean; outsideSample: boolean } | null;
  proof: { ok: boolean; slot?: number; succeeded?: boolean; poolInKeys?: boolean; error?: string } | null;
  error?: string | null;
};

export type Query = {
  mint?: string;
  pool?: string;
  stop?: string;
  stopPct?: string;
  entry?: string;
  start?: string;
  hours?: string;
  demo?: string;
};

const SOURCE_ERRORS: Record<string, string> = {
  pool_not_found: "CoinGecko has no Solana pool at that address.",
  pool_mint_mismatch: "That pool's base token is not the mint you entered.",
  no_pool_for_mint: "CoinGecko lists no Solana pool where this mint is the base token.",
};

const ABSTAIN_REASONS: Record<string, string> = {
  too_few_candles: `Fewer than ${RULES.MIN_CANDLES} candles with trades in this window.`,
  trades_incomplete: "The trade feed for the trigger candle was capped or outside the stored sample, so the trigger print can't be confirmed.",
  no_trade_at_or_below_stop: "The candle low reached your stop, but no individual trade at or below it was returned.",
  stop_not_below_entry: "The stop must be below the entry.",
  invalid_stop: "The stop price is not valid.",
};

const toLocal = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 16);
const fromLocal = (s: string) => Math.floor(Date.parse(s + ":00Z") / 1000);

export function Rehearsal({ initial, demos }: { initial: Query; demos: { label: string; query: Query }[] }) {
  const hasQuery = Boolean(initial.mint || initial.pool || initial.demo);
  const seed = hasQuery ? initial : demos[0].query;
  const [q, setQ] = useState<Query>(seed);
  const [mode, setMode] = useState<"price" | "pct">(seed.stopPct ? "pct" : "price");
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = useCallback(async (query: Query) => {
    setBusy(true);
    setError(null);
    const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== "") as [string, string][]);
    try {
      const res = await fetch(`/api/replay?${params}`);
      const j = await res.json();
      if (!res.ok) {
        setError(SOURCE_ERRORS[j.error] ?? j.error ?? `Request failed (${res.status}).`);
        setData(null);
      } else {
        setData(j);
        // Fill blank fields from what was actually replayed, so the form matches the chart.
        setQ((p) => ({
          ...p,
          start: p.start || String(j.result?.window?.from ?? ""),
          hours: p.hours || String(j.input?.hours ?? "24"),
        }));
      }
      window.history.replaceState(null, "", `/app?${params}`);
    } catch {
      setError("Network error. Try again, or load the demo replay.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    run(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k: keyof Query) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setQ((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Query = { ...q };
    if (mode === "price") delete next.stopPct;
    else delete next.stop;
    if (next.mint || next.pool) delete next.demo;
    run(next);
  };

  const loadDemo = (d: Query) => {
    setQ(d);
    setMode("price");
    run(d);
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.replace("/app?", "/r?"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the URL bar already holds the link */
    }
  };

  const r = data?.result;
  const isDemo = data?.source.kind === "replay";

  return (
    <div className="app-grid">
      <form className="card form-grid" onSubmit={submit} aria-label="Replay settings">
        <div>
          <strong>Your stop</strong>
          <div className="hint">Pick a Solana token or pool, a past window and a stop. Times are UTC.</div>
        </div>
        <label className="field">
          Token mint
          <input value={q.mint ?? ""} onChange={set("mint")} placeholder="e.g. 9BB6NFEc…pump" spellCheck={false} autoComplete="off" />
          <span className="hint">We use its deepest pool on CoinGecko. Or give a pool:</span>
        </label>
        <label className="field">
          Pool address (optional)
          <input value={q.pool ?? ""} onChange={set("pool")} placeholder="pool address" spellCheck={false} autoComplete="off" />
        </label>
        <label className="field">
          Entry price, USD (optional)
          <input value={q.entry ?? ""} onChange={set("entry")} inputMode="decimal" placeholder="defaults to the window open" />
        </label>
        <div className="field">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Stop</span>
            <span className="seg" role="group" aria-label="Stop unit">
              <button type="button" aria-pressed={mode === "price"} onClick={() => setMode("price")}>
                Price
              </button>
              <button type="button" aria-pressed={mode === "pct"} onClick={() => setMode("pct")}>
                % below entry
              </button>
            </span>
          </div>
          {mode === "price" ? (
            <input aria-label="Stop price, USD" value={q.stop ?? ""} onChange={set("stop")} inputMode="decimal" placeholder="stop price, USD" />
          ) : (
            <input aria-label="Stop percent below entry" value={q.stopPct ?? ""} onChange={set("stopPct")} inputMode="decimal" placeholder="e.g. 10" />
          )}
        </div>
        <div className="row2">
          <label className="field">
            Window start (UTC)
            <input
              type="datetime-local"
              value={q.start ? toLocal(Number(q.start)) : ""}
              onChange={(e) => setQ((p) => ({ ...p, start: String(fromLocal(e.target.value)) }))}
            />
          </label>
          <label className="field">
            Length
            <select value={q.hours ?? "24"} onChange={set("hours")}>
              {[6, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn primary" disabled={busy} type="submit">
          {busy ? "Replaying…" : "Replay this stop"}
        </button>
        <div className="field">
          <span>Recorded demos (no API calls)</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {demos.map((d) => (
              <button key={d.label} className="btn" type="button" onClick={() => loadDemo(d.query)} disabled={busy}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">Live runs use 3–5 CoinGecko calls. Past windows are cached.</p>
      </form>

      <section className="stack" aria-live="polite">
        {error ? <div className="notice error">{error}</div> : null}
        {!data && !error ? <div className="card muted">{busy ? "Loading the replay…" : "Run a replay to see the result."}</div> : null}
        {data && r ? (
          <>
            <div className="card stack">
              <div className="verdict">
                <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 650 }}>{VERDICTS[r.verdict]}</div>
                  {r.verdict === "abstain" && r.reason ? <div className="muted">{ABSTAIN_REASONS[r.reason] ?? r.reason}</div> : null}
                  <div className="hint">
                    {data.pool?.name ?? "Pool"} · {data.pool?.dex ?? "dex"} · <span className="num">{short(data.pool?.address)}</span> ·{" "}
                    {isDemo ? `Recorded replay, captured ${data.source.capturedAt?.slice(0, 10)}` : "Live from CoinGecko"}
                  </div>
                </div>
              </div>
              <ReplayChart
                candles={data.candles}
                stop={r.stop}
                entry={r.entry}
                printT={r.print?.t}
                printPrice={r.print?.price}
              />
              <div className="legend">
                <span>
                  <i style={{ background: "var(--entry)" }} />
                  Entry
                </span>
                <span>
                  <i style={{ background: "var(--accent)" }} />
                  Stop
                </span>
                <span>◎ First trade at or below the stop</span>
                <span>15-minute candles, USD</span>
              </div>
            </div>

            <div className="card stack">
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <strong>What the pool actually did</strong> <span className="tag observed">Observed</span>
              </div>
              <div className="metrics">
                <Metric k="Entry" v={price(r.entry)} />
                <Metric k="Stop" v={price(r.stop)} />
                <Metric k="Window low" v={price(r.window?.low)} />
                <Metric k="Window close" v={price(r.window?.close)} />
                <Metric k="First touch (candle, UTC)" v={r.trigger ? utc(r.trigger.candleStart).slice(5, 16) : "—"} />
                <Metric k="First trade ≤ stop" v={r.print ? price(r.print.price) : "—"} />
                <Metric k="Gap below stop" v={r.print ? bps(r.print.gapBps) : "—"} />
                <Metric k="Volume ≤ stop after it" v={r.depth ? `${usd(r.depth.usd)} · ${r.depth.count} trades` : "—"} />
                <Metric k="Candle closes ≤ stop" v={r.closesBelow != null ? String(r.closesBelow) : "—"} />
                <Metric k="If stopped at that trade" v={pct(r.stoppedReturnPct)} />
                <Metric k="If held to window close" v={pct(r.heldReturnPct)} />
              </div>
              {r.print && !r.print.sideMatched ? (
                <div className="notice">No sell printed at or below the stop in that candle; the first trade shown is a buy.</div>
              ) : null}
            </div>

            {r.print ? (
              <div className="card stack">
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <strong>Proof on Solana</strong> <span className="tag observed">Onchain</span>
                </div>
                <div className="muted" style={{ fontSize: 14 }}>
                  The first trade at or below your stop, {utc(r.print.t)}, {r.print.side} of {usd(r.print.usd)}.{" "}
                  {data.proof?.ok
                    ? `Solana RPC confirms slot ${data.proof.slot}, ${data.proof.succeeded ? "succeeded" : "failed"}, ${data.proof.poolInKeys ? "and the pool account is in the transaction" : "but the pool account was not found in it"}.`
                    : `Solana RPC check unavailable${data.proof?.error ? ` (${data.proof.error})` : ""}.`}{" "}
                  <a href={`https://solscan.io/tx/${r.print.tx}`} target="_blank" rel="noopener noreferrer">
                    View on Solscan
                  </a>
                </div>
              </div>
            ) : null}

            <div className="notice">
              Limits: this is one pool on one window. A candle low set by one small trade does not prove your exchange or keeper would have triggered.
              Other pools and RFQ venues may have traded differently. Not financial advice.
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn" type="button" onClick={share}>
                {copied ? "Link copied" : "Copy share link"}
              </button>
              <a className="btn" href={typeof window !== "undefined" ? window.location.search.replace(/^/, "/r") : "/r"}>
                Open share page
              </a>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}

function Metric({ k, v }: { k: string; v: string }) {
  return (
    <div className="metric">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}
