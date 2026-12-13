import { ViewTransition } from "react";
import Link from "next/link";
import { Header, Footer } from "./components/site";
import { ReplayShowcase } from "./components/ReplayShowcase";
import { ReplayChart } from "./components/chart";
import { StudyStrip } from "./components/study-strip";
import { ContourField, DataRule, StepArt, StudyRosette, TraceArt, VerdictGlyph } from "./components/art";
import { FeedbackForm, SubscribeForm } from "./components/forms";
import { bps, pct } from "./components/format";
import { DEMO_DEFAULT, DEMO_GAP } from "@/lib/api-replay.mjs";
import { recordedReplay } from "./recording";
import { VERDICTS, coverageNote } from "@/lib/replay.mjs";
import { rows as studyRows, study, studyStats } from "@/lib/study.mjs";

const FAQ: [string, React.ReactNode][] = [
  [
    "What does Stop Rehearsal actually tell me?",
    "It takes a stop price you are thinking about and replays it against a real past window of one Solana pool. It shows whether that pool's price reached your stop, the first real sell at or below it (in Solana slot order), how far below the stop that sell was, how much was sold down there, and whether the price closed back above the stop. Then it gives one of five plain verdicts.",
  ],
  [
    "Is this a prediction of what my stop will do next time?",
    "No. It is a replay of one past window. Markets change. It helps you see how a stop at that distance has behaved on that pool, not how it will behave.",
  ],
  [
    "Would my order really have filled at that trade?",
    "Not necessarily. The trade shown is someone else's real trade on that pool. Your exchange, wallet or keeper may trigger differently, at a different time, or route to another venue. A candle low set by one small trade is not proof your stop would have fired. We show the observed trade so you can judge, and we never claim a fill.",
  ],
  [
    "Where does the data come from?",
    <>
      CoinGecko supplies the pool’s candles, trade prices, sizes and sides. When we can identify the first qualifying sell, we use Solana’s <code>getTransaction</code> to check its transaction status, slot and pool account. You can inspect the records on Solscan.
    </>,
  ],
  [
    "Why did I get “abstain”?",
    "We abstain rather than guess. That happens when the window has too few candles, when the trade feed for the trigger candle was capped or unconfirmed, when only buys (no sells) printed at or below the stop, when several sells share the first Solana slot and the verdict depends on their unpublished order, or when there is no opening price and you gave no entry. Missing 15-minute candles from CoinGecko also lead to abstain when they come before the first touch (they could hide an earlier one), or after it when the closes that separate a wick from a clean stop-out can’t be confirmed. Gaps after the trigger that change neither the verdict nor the first sell are shown as a coverage note instead. An honest “not enough data” beats a confident wrong answer.",
  ],
  [
    "Which pools work?",
    "Any Solana pool CoinGecko lists. If you give a token mint, we use the highest-reserve pool, among the first page of pools CoinGecko lists for it, where that token is the base. Share links pin that pool. You can also paste a specific pool address.",
  ],
  [
    "Do I need to connect a wallet?",
    "No. Every replay works without one. The optional Your wallet page can read your public address from Phantom, or you can paste any address, to list the tokens you hold. It never asks you to sign, never places orders, and never holds funds.",
  ],
  ["Is this financial advice?", "No. It is an educational replay of public market data. You are responsible for your own trading decisions."],
];

export default function Home() {
  const wick = recordedReplay(DEMO_DEFAULT);
  const gap = recordedReplay(DEMO_GAP);
  const recordings = [wick, gap];
  const examples = recordings.map(({ fx, result, href, candles }) => {
    return {
      token: fx.pool.name.split("/")[0].trim().toUpperCase(),
      href,
      time: fx.start,
      verdict: result.verdict,
      stop: result.stop,
      sell: result.print?.price ?? null,
      size: result.print?.usd ?? null,
      gap: result.print?.gapBps ?? null,
      plot: <ReplayChart candles={candles} stop={result.stop} entry={result.entry} print={result.print} trigger={result.trigger} positionUsd={1000} variant="trace" />,
    };
  });

  return (
    <>
      <Header />
      <ViewTransition enter="page-in" exit="page-out" default="none">
      <main className="replay-landing" id="main">
        <ReplayShowcase examples={examples} />

        <section className="start-band" aria-label="Start from what you hold">
          <div className="wrap start-band-inner">
            <p>
              <strong>Holding long-tail Solana tokens?</strong> Paste your address and see which 5%, 10% and 20% stops were touched in the last 24 hours, then replay any of them.
            </p>
            <div className="start-band-actions">
              <Link className="btn primary" href="/wallet">Check your wallet <span aria-hidden="true">→</span></Link>
              <Link className="btn" href="/app">Replay any token</Link>
            </div>
          </div>
        </section>

        <section className="section recorded-section" id="examples" aria-labelledby="recorded-title">
          <div className="wrap">
            <p className="eyebrow">Recorded replays</p>
            <h2 id="recorded-title" data-reveal>One wick. One gap.</h2>
            <div className="two-col recorded-grid">
              {examples.map(({ token, href, stop, verdict, gap, time }, i) => {
                const { result, candles } = recordings[i];
                return (
                  <Link className="recorded-card" href={href} key={token}>
                    <div className="ticket-head">
                      <span className={`badge ${verdict}`}>{verdict.replace(/_/g, " ")}</span>
                      <span className="num">{new Date(time * 1000).toISOString().slice(0, 10)}</span>
                      <span className="recorded-arrow" aria-hidden="true">↗</span>
                    </div>
                    <div className="ticket-body">
                      <div>
                        <h3>{token}</h3>
                        <strong className="num">{bps(gap)} below stop</strong>
                      </div>
                      <TraceArt candles={candles} stop={stop} sell={result.print?.price ?? null} id={`trace-${i}`} />
                    </div>
                    <p>The window closed {result.closedBelowAtEnd ? "at or below" : "above"} the stop.</p>
                    <p className="recorded-returns"><span>Hypothetical returns</span> <b>{pct(result.stoppedReturnPct)}</b> at first sell <b>{pct(result.heldReturnPct)}</b> held</p>
                    {coverageNote(result, { short: true }) ? <p className="recorded-coverage">{coverageNote(result, { short: true })}</p> : null}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        <DataRule candles={wick.candles} stop={wick.result.stop} id="rule-wick" />

        <section className="section study-section" id="study" aria-labelledby="home-study-title">
          <div className="wrap stack">
            <div className="study-section-head" data-reveal>
              <div>
                <p className="eyebrow">Pool study</p>
                <h2 id="home-study-title">How often did prices recover?</h2>
                <p className="muted study-lead">
                  Across {studyStats.totalWindows.toLocaleString("en-US")} overlapping 24-hour windows of 15-minute CoinGecko candles
                  (10 days ending Dec 10, 2026), the median pool touched a 10% stop in <strong>{study.touchRate}</strong> of windows—and in the{" "}
                  {study.touchedPools} pools with a touch, a median <strong>{study.recoveryRate}</strong> of touched windows closed back above it.
                </p>
              </div>
              <div className="study-actions">
                <Link className="btn primary" href="/study">
                  Full {study.pools}-pool study <span aria-hidden="true">→</span>
                </Link>
                <a className="btn" href="/study.csv" download>Download CSV</a>
              </div>
            </div>
            <div className="study-art" data-reveal>
              <figure className="art-frame">
                <StudyRosette rows={studyRows} />
                <figcaption className="hint">
                  One spoke per pool. Length: share of windows that touched a 10% stop. Red: share of touched windows that closed back above it.
                </figcaption>
              </figure>
            </div>
            <div className="card" data-reveal>
              <StudyStrip rows={studyRows} study={study} stats={studyStats} />
            </div>
            <p className="hint" data-reveal>
              Each headline figure is the median of per-pool rates. Recovery covers only the {study.touchedPools} pools with a touch;{" "}
              {studyStats.untouchedPools} pools never hit −10%. Windows overlap, any low at least 10% below the window start counts even without
              a confirmed sell, and a recovery can include a longer dip than a “wick only” replay.
            </p>
          </div>
        </section>

        <DataRule candles={gap.candles} stop={gap.result.stop} id="rule-gap" />

        <section id="how" className="section">
          <div className="wrap">
            <p className="eyebrow">Method</p>
            <h2 data-reveal>How it works</h2>
            <div className="steps">
              <div data-reveal>
                <StepArt step={0} candles={wick.candles} stop={wick.result.stop} entry={wick.result.entry ?? null} />
                <h3>Pick the setup</h3>
                <p className="muted">A token mint or pool, your entry, a stop (price or % below entry) and a past window of 6 to 48 hours.</p>
              </div>
              <div data-reveal>
                <StepArt step={1} candles={wick.candles} stop={wick.result.stop} entry={wick.result.entry ?? null} />
                <h3>Replay real trades</h3>
                <p className="muted">
                  We load the pool&apos;s 15-minute candles from CoinGecko, find the first candle that reached your stop, then pull the individual
                  trades in that candle.
                </p>
              </div>
              <div data-reveal>
                <StepArt step={2} candles={wick.candles} stop={wick.result.stop} entry={wick.result.entry ?? null} />
                <h3>Read the verdict</h3>
                <p className="muted">
                  Fixed rules use the first sell, candle opens and closes to distinguish a wick, a gap through the stop and a clean stop-out. When the
                  first sell is identifiable, we check its transaction and show the Solana RPC result.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap two-col">
            <div className="stack" data-reveal>
              <h2>What the replay measures</h2>
              <p className="muted">
                Every number is labelled. <strong>Observed</strong> numbers come from the pool&apos;s own candles and trades. The stopped and held
                returns are <strong>hypothetical</strong> arithmetic on those prices. We never invent a fill price or a probability.
              </p>
              <ul className="ticks">
                <li>First sell at or below your stop, in Solana slot order, with its time and size</li>
                <li>Gap below the stop in basis points</li>
                <li>Sell volume at or below the stop</li>
                <li>How many candles closed at or below the stop and where the window ended</li>
                <li>Transaction checked with Solana RPC and linked to Solscan</li>
              </ul>
            </div>
            <div className="card stack verdict-list" data-reveal>
              <strong>The five verdicts</strong>
              {Object.entries(VERDICTS).map(([k, v]) => (
                <div key={k} className="verdict">
                  <VerdictGlyph verdict={k} />
                  <span className={`badge ${k}`}>{k.replace(/_/g, " ")}</span>
                  <span className="muted">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="section">
          <div className="wrap faq">
            <ContourField series={[wick.candles, gap.candles]} />
            <h2 data-reveal>FAQ</h2>
            {FAQ.map(([q, a]) => (
              <details key={q} data-reveal>
                <summary>{q}</summary>
                <div className="muted">{a}</div>
              </details>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="wrap two-col">
            <div className="stack" data-reveal>
              <h3>Get updates</h3>
              <SubscribeForm />
            </div>
            <div className="stack" id="feedback" data-reveal>
              <h3>Tell us what you think</h3>
              <FeedbackForm />
            </div>
          </div>
        </section>
      </main>
      </ViewTransition>
      <Footer>
        <DataRule candles={[...wick.candles]} stop={null} id="rule-footer" />
      </Footer>
    </>
  );
}
