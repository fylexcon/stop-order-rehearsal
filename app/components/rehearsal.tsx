"use client";

import { startTransition, useCallback, useEffect, useRef, useState, ViewTransition } from "react";
import { VERDICTS, RULES } from "@/lib/replay.mjs";
import { ReplayChart } from "./chart";
import { toLocalInput, fromLocalInput } from "@/lib/time.mjs";
import { shareQuery } from "@/lib/share.mjs";
import { price, usd, pct, bps, utc, short } from "./format";

export type Candle = [number, number, number, number, number, number];
export type Result = {
  verdict: keyof typeof VERDICTS;
  reason?: string;
  stop: number | null;
  entry?: number;
  window?: { from: number; to: number; candles: number; open: number; low: number; close: number };
  trigger?: { candleStart: number; candleOpen: number; candleLow: number; openGapBps: number; lowGapBps: number };
  print?: {
    t: number;
    slot?: number | null;
    side: string;
    price: number | null;
    usd: number | null;
    tx: string | null;
    gapBps: number | null;
    tie: { count: number; gapBpsMin: number; gapBpsMax: number; priceMin: number; priceMax: number } | null;
  };
  depth?: { usd: number; sellUsd: number; count: number; sellCount: number; unknownUsd: number };
  buysAtOrBelow?: number;
  firstCandleAt?: number | null;
  closesBelow?: number;
  closedBelowAtEnd?: boolean;
  heldReturnPct?: number | null;
  stoppedReturnPct?: number | null;
  stoppedReturnRange?: [number | null, number | null] | null;
};
type Basis = { entry: "entry" | "window_open"; stop: "price" | "pct_of_entry" | "pct_of_window_open"; openAt: number };
type Payload = {
  source: { kind: "live" | "replay"; id?: string; capturedAt?: string; fetchedAt?: string };
  pool: { address: string; name: string; dex: string | null; reserveUsd: number | null } | null;
  mint: string;
  candles: Candle[];
  result?: Result;
  input?: { start: number; hours: number };
  basis?: Basis | null;
  tradeSample: { count: number; complete: boolean; incomplete?: string | null; outsideSample: boolean } | null;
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
  no_cursor_metadata: "CoinGecko's trade feed did not confirm it was complete.",
};

const ABSTAIN_REASONS: Record<string, string> = {
  too_few_candles: `Fewer than ${RULES.MIN_CANDLES} candles with trades in this window.`,
  candles_incomplete: "CoinGecko returned a candle with missing or invalid prices. The price path is incomplete.",
  trades_incomplete:
    "The trade feed for the trigger candle was capped, unconfirmed, had rows without a price, or was outside the stored sample, so the first sell can't be confirmed.",
  no_trade_at_or_below_stop: "The candle low reached your stop, but no individual trade at or below it was returned.",
  no_sell_at_or_below_stop: "Only buys printed at or below your stop in that candle. A stop-sell needs a sell, so there is nothing to judge.",
  print_order_ambiguous:
    "The order of the earliest sells at or below your stop is unknown. Their prices lead to different verdicts.",
  opening_price_unavailable: "CoinGecko has no candle at the window start, so there is no opening price to use. Enter an entry price.",
  stop_not_below_entry: "The stop must be below the entry.",
  invalid_stop: "The stop price is not valid.",
};


export function Rehearsal({ initial, demos }: { initial: Query; demos: { label: string; query: Query }[] }) {
  const hasQuery = Boolean(initial.mint || initial.pool || initial.demo);
  const seed = hasQuery ? initial : demos[0].query;
  const [q, setQ] = useState<Query>(seed);
  const [mode, setMode] = useState<"price" | "pct">(seed.stopPct ? "pct" : "price");
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);
  // After the first result, a new result crossfades in (a view transition) instead of re-running the card entrance.
  const hasResult = useRef(false);
  const [swapped, setSwapped] = useState(false);
  const [runSeq, setRunSeq] = useState(0);

  const run = useCallback(async (query: Query) => {
    setBusy(true);
    setCopied(false);
    setError(null);
    const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== "") as [string, string][]);
    let shareParams = params;
    try {
      const res = await fetch(`/api/replay?${params}`);
      const j = await res.json();
      if (!res.ok || !j.result) {
        setError(SOURCE_ERRORS[j.error] ?? j.error ?? `Request failed (${res.status}).`);
        setData(null);
      } else {
        const show = () => {
          setData(j);
          setSwapped(hasResult.current);
          setRunSeq((n) => n + 1);
        };
        if (hasResult.current) startTransition(show);
        else show();
        hasResult.current = true;
        // Show what was actually replayed: the normalized start, and the pool a mint resolved
        // to. The pool goes into the URL so a share link can't switch pools later.
        shareParams = new URLSearchParams(shareQuery(Object.fromEntries(params), j));
        setQ((p) => ({
          ...p,
          start: j.input?.start ? String(j.input.start) : p.start,
          hours: String(j.input?.hours ?? p.hours ?? "24"),
        }));
      }
      window.history.replaceState(null, "", `/app?${shareParams}`);
    } catch {
      setData(null);
      setError("Could not load trades. Try again or select a recorded replay.");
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
  const fixedWindow = !!q.demo && !q.mint && !q.pool;

  const chartResetKey =
    data && r
      ? `${runSeq}-${data.source.id ?? data.source.kind}-${data.pool?.address ?? ""}-${r.window?.from ?? ""}-${r.window?.to ?? ""}-${r.stop ?? ""}-${r.entry ?? ""}`
      : "";

  const headlineGap = !r
    ? null
    : r.print?.tie
      ? {
          value: `${bps(r.print.tie.gapBpsMin)}–${bps(r.print.tie.gapBpsMax)}`,
          sub: `${r.print.tie.count} tied sells · range below stop`,
        }
      : r.print?.gapBps != null
        ? {
            value: bps(r.print.gapBps),
            sub: `below ${price(r.stop)} stop`,
          }
        : r.trigger
          ? {
              value: `${bps(r.trigger.lowGapBps)} low`,
              sub: "candle low vs stop · sell unconfirmed",
            }
          : r.verdict === "no_touch"
            ? {
                value: "No touch",
                sub: `window low ${price(r.window?.low)}`,
              }
            : {
                value: "Unjudged",
                sub: "see explanation below",
              };

  const headlineSell = !r
    ? null
    : r.print?.tie
      ? {
          value: `${price(r.print.tie.priceMin)}–${price(r.print.tie.priceMax)}`,
          sub: `${utc(r.print.t).slice(11, 19)} UTC · slot tie`,
        }
      : r.print?.price != null
        ? {
            value: price(r.print.price),
            sub: `${utc(r.print.t).slice(11, 19)} UTC${r.print.usd != null ? ` · ${usd(r.print.usd)}` : ""}`,
          }
        : r.verdict === "no_touch"
          ? {
              value: "None",
              sub: "stop never reached",
            }
          : {
              value: "—",
              sub: r.trigger ? `candle opens ${utc(r.trigger.candleStart).slice(11, 16)} UTC` : "no confirmed trigger",
            };

  return (
    <>
      <div className="recorded-presets" role="group" aria-label="Recorded examples">
        <span>Recorded examples</span>
        <div className="preset-buttons">
          {demos.map((d) => (
            <button key={d.label} className="btn" type="button" onClick={() => loadDemo(d.query)} disabled={busy}
              aria-pressed={(data ? data.source.id : q.demo) === d.query.demo}>
              {d.label}
            </button>
          ))}
        </div>
      </div>
      <div className="app-grid">
        <section className="stack replay-results" aria-label="Replay results" aria-busy={busy}>
          <div className="sr-only" role="status" aria-atomic="true">
            {busy ? "Loading replay" : error ?? (r ? `${data?.pool?.name ?? "Replay"}. ${r.verdict.replace(/_/g, " ")}. Gap below stop ${headlineGap?.value}.` : "")}
          </div>
          {busy && data ? <div className="notice">Updating replay. Previous results are shown below.</div> : null}
          {error ? <div className="notice error">{error} <a href="#settings">Review settings</a></div> : null}
          {!data && !error && (
            <div className="card replay-empty">
              {busy ? (
                <div className="replay-loading">
                  <strong>Loading the replay…</strong>
                  <div className="loading-chart" aria-hidden="true" />
                  <div className="loading-metrics" aria-hidden="true"><span /><span /><span /></div>
                </div>
              ) : "Your chart, verdict and trade evidence will appear here."}
            </div>
          )}
          {data && r ? (
            <ViewTransition key={`${r.window?.from}-${r.stop}-${data.pool?.address}`} enter="swap-in" exit="swap-out" default="none">
            <div className="stack" data-swap={swapped ? "" : undefined}>
              <div className="card stack replay-result-chart">
                <div className="result-caption">
                  <div>
                    <h2>{data.pool?.name ?? "Pool replay"}</h2>
                    <div className="hint">
                      {data.pool?.dex ?? "DEX"} · <span className="num">{short(data.pool?.address)}</span> ·{" "}
                      {isDemo ? `Recorded replay, captured ${data.source.capturedAt?.slice(0, 10)}` : "Live from CoinGecko"}
                    </div>
                  </div>
                  <span className={`badge chart-verdict-badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
                </div>
                {headlineGap && headlineSell ? (
                  <dl className="chart-headline" aria-label="Key replay outcome">
                    <div className="chart-headline-item chart-headline-gap">
                      <dt>Gap below stop</dt>
                      <dd className={`num tone-${r.verdict}`}>{headlineGap.value}</dd>
                      <span className="chart-headline-sub">{headlineGap.sub}</span>
                    </div>
                    <div className="chart-headline-item chart-headline-sell">
                      <dt>First sell ≤ stop</dt>
                      <dd className="num">{headlineSell.value}</dd>
                      <span className="chart-headline-sub">{headlineSell.sub}</span>
                    </div>
                    <div className="chart-headline-item chart-headline-levels">
                      <dt>Stop · Entry</dt>
                      <dd className="num">{price(r.stop)}</dd>
                      <span className="chart-headline-sub">Entry {price(r.entry)}</span>
                    </div>
                  </dl>
                ) : null}
                <ReplayChart
                  candles={data.candles}
                  stop={r.stop}
                  entry={r.entry}
                  print={r.print}
                  trigger={r.trigger}
                  verdict={r.verdict}
                  interactive
                  resetKey={chartResetKey}
                />
                <div className="legend chart-legend-row">
                  <span>
                    <i style={{ background: "var(--entry)" }} />
                    Entry
                  </span>
                  <span>
                    <i style={{ background: "var(--accent)" }} />
                    Stop
                  </span>
                  {r.print && <span>{r.print.tie ? "Tied sell range" : "◎ First sell ≤ stop"}</span>}
                  <span>15m candles, USD (UTC)</span>
                  <span className="chart-legend-hint">Tap, drag or use ←/→ to inspect</span>
                </div>
                <p className="result-explanation">
                  {r.verdict === "abstain" && r.reason ? (ABSTAIN_REASONS[r.reason] ?? r.reason) : VERDICTS[r.verdict]}
                </p>
              </div>

              <div className="card stack" data-reveal>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <strong>What the pool actually did</strong> <span className="tag observed">Observed</span>
                </div>
                <div className="metrics">
                  <Metric k={data.basis?.entry === "window_open" ? "Entry (window open)" : "Entry (input)"} v={price(r.entry)} />
                  <Metric k={data.basis?.stop === "price" || !data.basis ? "Stop" : `Stop (% of ${data.basis.stop === "pct_of_entry" ? "entry" : "window open"})`} v={price(r.stop)} />
                  <Metric k="Window (UTC)" v={r.window ? `${utc(r.window.from).slice(5, 16)} → ${utc(r.window.to).slice(5, 16)}` : data.input ? utc(data.input.start).slice(5, 16) : "—"} />
                  <Metric k="Window low" v={price(r.window?.low)} />
                  <Metric k="Window close" v={price(r.window?.close)} />
                  <Metric k="First touch (candle, UTC)" v={r.trigger ? utc(r.trigger.candleStart).slice(5, 16) : "—"} />
                  <Metric
                    k="First sell ≤ stop"
                    v={r.print ? (r.print.tie ? `${price(r.print.tie.priceMin)}–${price(r.print.tie.priceMax)}` : price(r.print.price)) : "—"}
                  />
                  <Metric k="Gap below stop" v={r.print ? (r.print.tie ? `${bps(r.print.tie.gapBpsMin)}–${bps(r.print.tie.gapBpsMax)}` : bps(r.print.gapBps)) : "—"} />
                  <Metric
                    k="Sell volume ≤ stop from the trigger slot or second"
                    v={r.depth ? `${usd(r.depth.sellUsd)} · ${r.depth.sellCount} sells${r.depth.unknownUsd ? ` (+${r.depth.unknownUsd} unsized)` : ""}` : "—"}
                  />
                  <Metric k="Candle closes ≤ stop" v={r.closesBelow != null ? String(r.closesBelow) : "—"} />
                </div>
                {r.print?.tie ? (
                  <div className="notice">
                    {r.print.tie.count} sells could have come first. CoinGecko&apos;s data leaves their order unresolved, so these metrics show the range.
                  </div>
                ) : null}
                {r.buysAtOrBelow ? (
                  <div className="hint">
                    {r.buysAtOrBelow} buy{r.buysAtOrBelow === 1 ? "" : "s"} also printed at or below the stop in that candle. They show the touch but are not
                    what a stop-sell would meet.
                  </div>
                ) : null}
              </div>

              {r.stoppedReturnPct != null || r.heldReturnPct != null ? (
                <div className="card stack" data-reveal>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <strong>What-if returns</strong> <span className="tag modelled">Hypothetical</span>
                  </div>
                  <div className="metrics">
                    <Metric
                      k="If sold at that first sell"
                      v={r.stoppedReturnRange ? `${pct(r.stoppedReturnRange[0])} to ${pct(r.stoppedReturnRange[1])}` : pct(r.stoppedReturnPct)}
                    />
                    <Metric k="If held to window close" v={pct(r.heldReturnPct)} />
                  </div>
                  <div className="hint">Arithmetic on observed prices from the entry. Not a fill: your order may have filled elsewhere, later, or not at all.</div>
                </div>
              ) : null}

              {r.print?.tx ? (
                <div className="card stack" data-reveal>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <strong>Proof on Solana</strong> <span className="tag observed">Onchain</span>
                  </div>
                  <div className="muted" style={{ fontSize: 14 }}>
                    The first sell at or below your stop, {utc(r.print.t)}
                    {r.print.slot != null ? `, slot ${r.print.slot}` : ""}, {usd(r.print.usd)}.{" "}
                    {data.proof?.ok
                      ? `Solana RPC confirms slot ${data.proof.slot}, ${data.proof.succeeded ? "succeeded" : "failed"}, ${data.proof.poolInKeys ? "and the pool account is in the transaction" : "but the pool account was not found in it"}.`
                      : `Solana RPC check unavailable${data.proof?.error ? ` (${data.proof.error})` : ""}.`}{" "}
                    <a href={`https://solscan.io/tx/${r.print.tx}`} target="_blank" rel="noopener noreferrer">
                      View on Solscan
                    </a>
                  </div>
                </div>
              ) : null}

              <div className="notice" data-reveal>
                Limits: this is one pool on one window. A candle low set by one small trade does not prove your exchange or keeper would have triggered.
                Other pools and RFQ venues may have traded differently. Not financial advice.
              </div>
              <div style={{ display: "flex", gap: 10 }} data-reveal>
                <button className="btn" type="button" onClick={share}>
                  {copied ? "Link copied" : "Copy share link"}
                </button>
                <a className="btn" href={typeof window !== "undefined" ? window.location.search.replace(/^/, "/r") : "/r"}>
                  Open share page
                </a>
              </div>
            </div>
            </ViewTransition>
          ) : null}
        </section>

        <form id="settings" className="card form-grid replay-settings" onSubmit={submit} aria-label="Replay settings" data-reveal>
          <div>
            <h2>Replay settings</h2>
            <p className="hint">{fixedWindow
              ? "Recorded replays use a fixed UTC window. Change the entry or stop, or enter a mint or pool to choose a different window."
              : "Times are UTC."}</p>
          </div>
          <label className="field">
            Token mint
            <input value={q.mint ?? ""} onChange={set("mint")} placeholder="e.g. 9BB6NFEc…pump" spellCheck={false} autoComplete="off" />
            <span className="hint">CoinGecko’s highest-reserve match on the first page. A pool address overrides it.</span>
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
                disabled={fixedWindow}
                step={900}
                value={toLocalInput(q.start)}
                onChange={(e) => setQ((p) => ({ ...p, start: fromLocalInput(e.target.value) }))}
              />
            </label>
            <label className="field">
              Length
              <select disabled={fixedWindow} value={q.hours ?? "24"} onChange={set("hours")}>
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
        </form>
      </div>
    </>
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
