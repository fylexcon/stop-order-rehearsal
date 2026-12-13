"use client";

import { stopLadder } from "@/lib/ladder.mjs";
import { startTransition, useCallback, useEffect, useRef, useState, ViewTransition } from "react";
import { VERDICTS, explainVerdict, parsePositionUsd, shortfallRangeText, shortfallText } from "@/lib/replay.mjs";
import { customSettings } from "@/lib/settings.mjs";
import { SolscanLinks } from "./solscan-links";
import { Count } from "./motion";
import { ReplayChart } from "./chart";
import { ExitQuote } from "./exit-quote";
import { toLocalInput, fromLocalInput } from "@/lib/time.mjs";
import { isVerified, shareQuery } from "@/lib/share.mjs";
import { price, usd, pct, bps, utc } from "./format";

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
  size?: string;
};

const SOURCE_ERRORS: Record<string, string> = {
  pool_not_found: "CoinGecko has no Solana pool at that address.",
  pool_mint_mismatch: "That pool's base token is not the mint you entered.",
  no_pool_for_mint: "CoinGecko lists no Solana pool where this mint is the base token.",
  no_cursor_metadata: "CoinGecko's trade feed did not confirm it was complete.",
};

export function Rehearsal({ initial, response, demos, example }: { initial: Query; example: React.ReactNode; response?: Payload; demos: { label: string; query: Query }[] }) {
  const hasQuery = Boolean(initial.mint || initial.pool || initial.demo);
  const loaded = response?.result ? response : null;
  const [q, setQ] = useState<Query>(() => loaded?.input
    ? { ...initial, start: String(loaded.input.start), hours: String(loaded.input.hours) }
    : initial);
  const [size, setSize] = useState<string>(initial.size ?? "100");
  const [shareBase, setShareBase] = useState<Record<string, string> | null>(() => {
    const base = { ...initial };
    delete base.size;
    return loaded ? shareQuery(base, loaded) : null;
  });
  const [mode, setMode] = useState<"price" | "pct">(initial.stopPct ? "pct" : "price");
  const edited = useRef(new Set<keyof Query>());
  const pending = useRef<AbortController | null>(null);
  const [data, setData] = useState<Payload | null>(loaded);
  const [error, setError] = useState<string | null>(response?.error ? SOURCE_ERRORS[response.error] ?? response.error : null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Crossfade successive results when the browser supports view transitions.
  const hasResult = useRef(!!loaded);
  const [runSeq, setRunSeq] = useState(0);

  const sizeRef = useRef(size);
  sizeRef.current = size;

  const run = useCallback(async (query: Query) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setCopied(false);
    setError(null);
    const replayEntries = Object.entries(query).filter(([k, v]) => k !== "size" && v != null && v !== "") as [string, string][];
    const params = new URLSearchParams(replayEntries);
    let nextShareBase: Record<string, string> = Object.fromEntries(params);
    try {
      const res = await fetch(`/api/replay?${params}`, { signal: controller.signal });
      const j = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok || !j.result) {
        setError(SOURCE_ERRORS[j.error] ?? j.error ?? `Request failed (${res.status}).`);
        setData(null);
        setShareBase(null);
      } else {
        const show = () => {
          setData(j);
          setRunSeq((n) => n + 1);
        };
        if (hasResult.current) startTransition(show);
        else show();
        hasResult.current = true;
        // Show what was actually replayed: the normalized start, and the pool a mint resolved
        // to. The pool goes into the URL so a share link can't switch pools later.
        nextShareBase = shareQuery(Object.fromEntries(params), j);
        setShareBase(nextShareBase);
        setQ((p) => ({
          ...p,
          start: j.input?.start ? String(j.input.start) : p.start,
          hours: String(j.input?.hours ?? p.hours ?? "24"),
        }));
      }
      const urlParams = new URLSearchParams(nextShareBase);
      if (parsePositionUsd(sizeRef.current) != null) urlParams.set("size", sizeRef.current.trim());
      window.history.replaceState(null, "", `/app?${urlParams}`);
    } catch {
      if (controller.signal.aborted) return;
      setData(null);
      setShareBase(null);
      setError("Could not load trades. Try again or select a recorded replay.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => () => pending.current?.abort(), []);

  const positionUsd = parsePositionUsd(size);

  const shareQueryString = shareBase
    ? new URLSearchParams({
        ...shareBase,
        ...(positionUsd != null ? { size: size.trim() } : {}),
      }).toString()
    : "";
  const shareHref = shareQueryString ? `/r?${shareQueryString}` : "/r";

  useEffect(() => {
    if (!shareBase) return;
    window.history.replaceState(null, "", shareQueryString ? `/app?${shareQueryString}` : "/app");
  }, [shareBase, shareQueryString]);

  const startCustom = (address?: Pick<Query, "mint" | "pool">) => {
    // A late demo response must not restore its window after the user switches pools.
    pending.current?.abort();
    setBusy(false);
    setData(null);
    setShareBase(null);
    setError(null);
    const next: Query = customSettings({
      entry: edited.current.has("entry") ? q.entry : undefined,
      stop: mode === "price" && edited.current.has("stop") ? q.stop : undefined,
      stopPct: mode === "pct" && edited.current.has("stopPct") ? q.stopPct : undefined,
    });
    edited.current.clear();
    setMode(next.stop ? "price" : "pct");
    setQ({ ...next, ...address });
    window.history.replaceState(null, "", "/app");
  };

  const set = (k: keyof Query) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.value;
    if (q.demo && (k === "mint" || k === "pool") && value.trim()) return startCustom({ [k]: value });
    edited.current.add(k);
    setQ((p) => ({ ...p, [k]: value }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Query = { ...q };
    if (mode === "price") delete next.stopPct;
    else delete next.stop;
    if (next.mint || next.pool) delete next.demo;
    run(next);
  };

  const loadDemo = (d: Query) => {
    edited.current.clear();
    setQ(d);
    setMode("price");
    run(d);
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(new URL(shareHref, window.location.origin).toString());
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

  const printShortfall = !r || positionUsd == null
    ? null
    : r.print?.tie
      ? shortfallRangeText(r.print.tie.gapBpsMin, r.print.tie.gapBpsMax, positionUsd, "shortfall")
      : r.print?.gapBps != null
        ? shortfallText(r.print.gapBps, positionUsd, "shortfall")
        : r.trigger
          ? (() => {
              const t = shortfallText(r.trigger.lowGapBps, positionUsd, "at the candle low");
              return t ? `up to ${t}` : null;
            })()
          : null;

  const headlineGap = !r
    ? null
    : r.print?.tie
      ? {
          value: `${bps(r.print.tie.gapBpsMin)}–${bps(r.print.tie.gapBpsMax)}`,
          sub: printShortfall
            ? `${printShortfall} · ${r.print.tie.count} tied sells`
            : `${r.print.tie.count} tied sells · range below stop`,
        }
      : r.print?.gapBps != null
        ? {
            value: bps(r.print.gapBps),
            sub: printShortfall
              ? `${printShortfall} · below ${price(r.stop)} stop`
              : `below ${price(r.stop)} stop`,
          }
        : r.trigger
          ? {
              value: `${bps(r.trigger.lowGapBps)} low`,
              sub: printShortfall
                ? `${printShortfall} · sell unconfirmed`
                : "candle low vs stop · sell unconfirmed",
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
      <div className="recorded-presets" role="group" aria-label="Replay mode">
        <span className="mode-label">Replay mode</span>
        <div className="preset-buttons">
          <button className="btn" type="button" aria-pressed={!fixedWindow} onClick={() => fixedWindow && startCustom()}>
            Custom
          </button>
          {demos.map((d) => (
            <button key={d.label} className="btn" type="button" onClick={() => loadDemo(d.query)} disabled={busy}
              aria-pressed={(data ? data.source.id : q.demo) === d.query.demo}>
              <span className="preset-long">{d.label}</span><span className="preset-short">{d.label.split(" · ")[0]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`app-grid${!data && !busy ? " custom-start" : ""}`}>
        <section className="stack replay-results" aria-label="Replay results" aria-busy={busy}>
          <div className="sr-only" role="status" aria-atomic="true">
            {busy ? "Loading replay" : r ? `${data?.pool?.name ?? "Replay"}. ${r.verdict.replace(/_/g, " ")}. Gap below stop ${headlineGap?.value}${printShortfall ? `, ${printShortfall}` : ""}.` : ""}
          </div>
          {loaded && <noscript><a className="btn" href={`/r?${new URLSearchParams(initial)}`}>This replay</a></noscript>}
          {busy && data ? <div className="notice">Updating replay. Previous results are shown below.</div> : null}
          {!data && (
            <div className="stack starter">
            <div className="replay-empty">
              <div className="replay-intro">
                <strong>{busy ? "Replaying the selected window…" : "Replay a Solana pool’s trades"}</strong>
                <span>Enter a mint or pool to find the first sell at or below your stop and see where the window closed.</span>
                <span>Compare hypothetical returns from selling at that price and holding to the close. No signing or orders.</span>
                <noscript>
                  JavaScript is required for custom replays. View recorded results here.
                  <div className="preset-buttons">
                    {hasQuery ? <a className="btn primary" href={`/r?${new URLSearchParams(Object.entries(initial).filter(([, v]) => v) as [string, string][])}`}>This replay</a> : null}
                    {demos.map(({ label, query }) => (
                      <a key={label} className="btn" href={`/r?${new URLSearchParams(query)}`}>{label}</a>
                    ))}
                  </div>
                </noscript>
              </div>
            </div>
            {!busy && <div className="sample card stack">
              {example}
              <button className="btn" type="button" onClick={() => loadDemo(demos[0].query)}>Inspect the recorded trades ↗</button>
            </div>}
            </div>
          )}
          {data && r ? (
            <ViewTransition key={`${r.window?.from}-${r.stop}-${data.pool?.address}`} enter="swap-in" exit="swap-out" default="none">
            <div className="stack">
              <div className="card stack replay-result-chart">
                <div className="result-caption">
                  <div>
                    <h2>{data.pool?.name ?? "Pool replay"}</h2>
                    <div className="hint">
                      {data.pool?.dex ?? "DEX"} ·{" "}
                      {isDemo ? `Recorded replay, captured ${data.source.capturedAt?.slice(0, 10)}` : "Live from CoinGecko"}
                    </div>
                    <SolscanLinks pool={data.pool?.address} mint={data.mint} tx={r.print?.tx} verified={isVerified(data)} />
                  </div>
                  <span className={`badge chart-verdict-badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
                </div>
                {headlineGap && headlineSell ? (
                  <dl className="chart-headline" aria-label="Key replay outcome">
                    <div className="chart-headline-item chart-headline-gap">
                      <dt>Gap below stop</dt>
                      <dd className={`num tone-${r.verdict}`}><Count value={headlineGap.value} /></dd>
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
                  positionUsd={positionUsd}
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
                  {explainVerdict(r, { positionUsd })}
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
                  <Metric
                    k="Gap below stop"
                    v={r.print ? (r.print.tie ? `${bps(r.print.tie.gapBpsMin)}–${bps(r.print.tie.gapBpsMax)}` : bps(r.print.gapBps)) : "—"}
                    sub={r.print && printShortfall ? printShortfall : null}
                  />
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
                {r.print && printShortfall ? (
                  <div className="hint">
                    Dollar shortfall multiplies the observed basis-point gap by your entered position value at the stop — arithmetic on the observed print, not a guaranteed fill.
                  </div>
                ) : null}
                {r.buysAtOrBelow ? (
                  <div className="hint">
                    {r.buysAtOrBelow} buy{r.buysAtOrBelow === 1 ? "" : "s"} also printed at or below the stop in that candle. They show the touch but are not
                    what a stop-sell would meet.
                  </div>
                ) : null}
              </div>

              {r.entry && data.candles.length ? (
                <div className="card stack stop-ladder" data-reveal>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <strong>Stop ladder: other distances in this window</strong> <span className="tag observed">Observed · candles</span>
                  </div>
                  <ul className="ladder">
                    {stopLadder(data.candles, r.entry).map((row) => {
                      const current = r.stop != null && Math.abs(row.stop - r.stop) / r.stop < 1e-3;
                      return (
                        <li key={row.pct} className={`ladder-row${row.touched ? " touched" : ""}${current ? " current" : ""}`}>
                          <span className="ladder-pct num">−{row.pct}%</span>
                          <span className="ladder-bar" aria-hidden="true">
                            <i style={{ width: `${Math.min(100, row.touched ? 18 + Math.min(82, (row.deepestBps ?? 0) / 20) : 6)}%` }} />
                          </span>
                          <span className="ladder-text">
                            {row.touched
                              ? `Touched ${utc(row.firstTouch).slice(5, 16)} · ${row.closesBelow} close${row.closesBelow === 1 ? "" : "s"} at or below · ended ${row.endedBelow ? "at or below" : "above"}`
                              : "Never touched"}
                          </span>
                          {current ? (
                            <span className="hint">This replay</span>
                          ) : (
                            <button type="button" className="btn ladder-run" disabled={busy}
                              onClick={() => {
                                const next: Query = { ...(shareBase ?? q), stopPct: String(row.pct) };
                                delete next.stop;
                                setMode("pct");
                                setQ((p) => ({ ...p, stop: "", stopPct: String(row.pct) }));
                                run(next);
                              }}>
                              Replay
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="hint">
                    Distances below the {data.basis?.entry === "window_open" ? "window open" : "entry"} ({price(r.entry)}). Candle lows can come from one small trade or a buy,
                    so a touch here is not a verdict. Replay a row to find its first real sell.
                  </div>
                </div>
              ) : null}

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
                    <strong>Solana RPC result</strong>
                  </div>
                  <div className="muted" style={{ fontSize: 14 }}>
                    The first sell at or below your stop, {utc(r.print.t)}
                    {r.print.slot != null ? `, slot ${r.print.slot}` : ""}, {usd(r.print.usd)}.{" "}
                    {data.proof?.ok
                      ? `Solana RPC reports slot ${data.proof.slot ?? "unknown"}. ${data.proof.succeeded ? "The transaction succeeded." : "Success could not be confirmed."} ${data.proof.poolInKeys ? "The transaction includes the pool account." : "The pool account was not found."}`
                      : `Solana RPC check unavailable${data.proof?.error ? ` (${data.proof.error})` : ""}.`}{" "}
                    {data.proof?.ok && r.print.slot != null && data.proof.slot !== r.print.slot && "RPC did not confirm the CoinGecko slot. "}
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
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }} data-reveal>
                <button className="btn" type="button" onClick={share}>
                  {copied ? "Link copied" : "Copy share link"}
                </button>
                <a className="btn" href={shareHref}>
                  Open share page
                </a>
              </div>
            </div>
            </ViewTransition>
          ) : null}
          {data && r && data.mint && r.stop != null && r.stop > 0 ? (
            <ExitQuote key={runSeq} mint={data.mint} stop={r.stop} size={size} onSizeChange={setSize} />
          ) : null}
        </section>

        <form id="settings" tabIndex={-1} className="card form-grid replay-settings" onSubmit={submit} aria-label="Replay settings" data-reveal>
          <div>
            <h2>Replay settings</h2>
            <p className="hint">{fixedWindow
              ? "Recorded replays use a fixed UTC window. Change the entry or stop, or enter a mint or pool to choose a different window."
              : "Times are UTC. Leave entry blank to use the opening price at the window start."}</p>
          </div>
          <label className="field">
            Token mint
            <input value={q.mint ?? ""} onChange={set("mint")} placeholder="e.g. 9BB6NFEc…pump" spellCheck={false} autoComplete="off" />
            <span className="hint">Enter a mint or pool address. If you enter both, the pool’s base token must match the mint.</span>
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
            <div className="field-head">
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
              <input required aria-label="Stop price, USD" value={q.stop ?? ""} onChange={set("stop")} inputMode="decimal" placeholder="stop price, USD" />
            ) : (
              <input required aria-label="Stop percent below entry" value={q.stopPct ?? ""} onChange={set("stopPct")} inputMode="decimal" placeholder="e.g. 10" />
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
          <label className="field">
            Position size at stop, USD (optional)
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="e.g. 1000"
            />
            <span className="hint">Shows the dollar shortfall alongside basis points and sets today’s live quote size.</span>
          </label>
          {error && <div role="alert" className="notice error">{error}</div>}
          <button className="btn primary" disabled={busy} type="submit">
            {busy ? "Replaying…" : "Replay this stop"}
          </button>
        </form>
      </div>
    </>
  );
}

function Metric({ k, v, sub }: { k: string; v: string; sub?: string | null }) {
  return (
    <div className="metric">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
      {sub ? <div className="hint">{sub}</div> : null}
    </div>
  );
}
