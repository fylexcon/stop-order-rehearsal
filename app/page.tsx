import { ViewTransition } from "react";
import Link from "next/link";
import { Header, Footer, PoweredBy } from "./components/site";
import { ReplayChart } from "./components/chart";
import { FeedbackForm, SubscribeForm } from "./components/forms";
import { price, usd, bps, pct, utc } from "./components/format";
import { DEMO_DEFAULT, DEMO_GAP, DEMOS } from "@/lib/api-replay.mjs";
import { replay, VERDICTS } from "@/lib/replay.mjs";
import { INTERVAL } from "@/lib/rehearse.mjs";
import { demoVideo } from "@/lib/demo-video.mjs";
import type { Candle, Result } from "./components/rehearsal";

const FAQ: [string, React.ReactNode][] = [
  [
    "What does Stop Rehearsal actually tell me?",
    "It takes a stop price you are thinking about and replays it against a real past window of one Solana pool. It shows whether that pool's price reached your stop, the first real sell at or below it (in Solana slot order), how far below the stop that sell was, how much was sold down there, and whether the price recovered. Then it gives one of five plain verdicts.",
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
      Candles and individual trades come from the CoinGecko onchain API (GeckoTerminal data) for the exact pool. The first sell at or below your stop is then checked on Solana mainnet with RPC <code>getTransaction</code>, and linked to Solscan.
    </>,
  ],
  [
    "Why did I get “abstain”?",
    "We abstain rather than guess. That happens when the window has too few candles, when the trade feed for the trigger candle was capped or unconfirmed, when only buys (no sells) printed at or below the stop, when several sells share the first Solana slot and the verdict depends on their unpublished order, or when there is no opening price and you gave no entry. An honest “not enough data” beats a confident wrong answer.",
  ],
  [
    "Which pools work?",
    "Any Solana pool CoinGecko lists. If you give a token mint, we use the highest-reserve pool, among the first page of pools CoinGecko lists for it, where that token is the base. Share links pin that pool. You can also paste a specific pool address.",
  ],
  [
    "Do I need to connect a wallet?",
    "No. Stop Rehearsal is read-only. It never asks for a wallet, never places orders, and never holds funds.",
  ],
  ["Is this financial advice?", "No. It is an educational replay of public market data. You are responsible for your own trading decisions."],
];

function recordedReplay(preset: typeof DEMO_DEFAULT) {
  const fx = DEMOS[preset.id];
  const result = replay({
    candles: fx.candles,
    interval: INTERVAL,
    trades: fx.trades.filter((t: { t: number }) => t.t >= fx.start),
    tradesComplete: true,
    stop: preset.stop,
    entry: preset.entry,
  }) as unknown as Result;
  const href = `/app?demo=${preset.id}&stop=${preset.stop}&entry=${Number(preset.entry.toPrecision(6))}`;
  return { fx, result, href };
}

export default function Home() {
  const { fx, result: r, href: demoHref } = recordedReplay(DEMO_DEFAULT);
  const gap = recordedReplay(DEMO_GAP);
  const video = demoVideo();
  const candles = fx.candles.map((c: { t: number; o: number; h: number; l: number; c: number; v: number }) => [c.t, c.o, c.h, c.l, c.c, c.v]) as Candle[];

  return (
    <>
      <Header />
      <ViewTransition enter="page-in" exit="page-out" default="none">
      <main className="replay-landing" id="main">
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">Solana stop-loss replay</p>
              <h1>Look below <em>your&nbsp;stop.</em></h1>
              <p className="lead">
                Replay a stop-loss against real Solana trades. Find the first sell, see the gap, and check whether price recovered.
              </p>
              <div className="hero-actions">
                <Link className="btn primary" href="/app">
                  Replay a stop <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-link" href={demoHref}>
                  Try the FARTCOIN example <span aria-hidden="true">↗</span>
                </Link>
                {video && (
                  <a className="text-link" href="#demo">
                    Watch the demo <span aria-hidden="true">↓</span>
                  </a>
                )}
              </div>
              <div className="hero-attribution">
                <span>Read-only · No wallet needed</span><PoweredBy />
              </div>
            </div>
            <figure className="hero-chart">
              <div className="feature-chart-head">
                <div>
                  <span className="feature-chart-label">FARTCOIN / SOL</span>
                  <strong data-countup>{bps(r.print?.gapBps)}</strong>
                  <span>First sell below the stop</span>
                </div>
                <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
              </div>
              <ReplayChart candles={candles} stop={r.stop} entry={r.entry} printT={r.print?.t} printPrice={r.print?.price} variant="trace" />
              <div className="legend replay-legend">
                <span><i className="legend-entry" />Entry</span>
                <span><i className="legend-stop" />Stop</span>
                <span><i className="legend-sell" />First sell</span>
              </div>
              <figcaption>Recorded replay · {utc(fx.start)} · 15-minute closes</figcaption>
            </figure>
          </div>
        </section>

        <dl className="wrap replay-snapshot" aria-label="FARTCOIN replay metrics">
          <div data-reveal><dt>Stop price</dt><dd data-countup>{price(r.stop)}</dd></div>
          <div data-reveal><dt>First sell price</dt><dd data-countup>{price(r.print?.price)}</dd></div>
          <div data-reveal><dt>First sell size</dt><dd data-countup>{usd(r.print?.usd)}</dd></div>
        </dl>

        <section className="section recorded-section" id="examples" aria-labelledby="recorded-title">
          <div className="wrap">
            <h2 id="recorded-title" data-reveal>Two recorded replays</h2>
            <div className="two-col recorded-grid">
              <Link className="recorded-card" href={demoHref} data-reveal>
                <div>
                  <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
                  <h3>FARTCOIN</h3>
                  <p>The first sell was {bps(r.print?.gapBps)} below the stop. Price recovered.</p>
                  <p className="recorded-returns">Hypothetical returns · {pct(r.stoppedReturnPct)} at first sell · {pct(r.heldReturnPct)} held</p>
                </div>
                <span className="recorded-arrow" aria-hidden="true">↗</span>
              </Link>
              <Link className="recorded-card" href={gap.href} data-reveal>
                <div>
                  <span className={`badge ${gap.result.verdict}`}>{gap.result.verdict.replace(/_/g, " ")}</span>
                  <h3>Chadmas</h3>
                  <p>The first sell was already {bps(gap.result.print?.gapBps)} below the stop.</p>
                  <p className="recorded-returns">Hypothetical returns · {pct(gap.result.stoppedReturnPct)} at first sell · {pct(gap.result.heldReturnPct)} held</p>
                </div>
                <span className="recorded-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </section>

        {video && (
          <section className="section" id="demo" aria-labelledby="demo-title">
            <div className="wrap">
              <h2 id="demo-title" data-reveal>Watch the demo</h2>
              {video.embedUrl ? (
                <div className="demo-video" data-reveal>
                  <iframe src={video.embedUrl} title="Stop-order Rehearsal demo video" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
                </div>
              ) : (
                <a className="recorded-card demo-link" href={video.watchUrl} target="_blank" rel="noopener noreferrer" data-reveal>
                  <div>
                    <h3>Demo video</h3>
                    <p>Watch the walkthrough on {video.provider}.</p>
                  </div>
                  <span className="recorded-arrow" aria-hidden="true">↗</span>
                </a>
              )}
              {video.embedUrl && (
                <p className="demo-source">
                  <a className="text-link" href={video.watchUrl} target="_blank" rel="noopener noreferrer">
                    Open on {video.provider} <span aria-hidden="true">↗</span>
                  </a>
                </p>
              )}
            </div>
          </section>
        )}

        <section id="how" className="section">
          <div className="wrap">
            <h2 data-reveal>How it works</h2>
            <div className="steps">
              <div data-reveal>
                <h3>Pick the setup</h3>
                <p className="muted">A token mint or pool, your entry, a stop (price or % below entry) and a past window of 6 to 48 hours.</p>
              </div>
              <div data-reveal>
                <h3>Replay real trades</h3>
                <p className="muted">
                  We load the pool&apos;s 15-minute candles from CoinGecko, find the first candle that reached your stop, then pull the individual
                  trades in that candle.
                </p>
              </div>
              <div data-reveal>
                <h3>Read the verdict</h3>
                <p className="muted">
                  Fixed rules use the prices and trades shown to distinguish a wick, a gap through the stop and a break that holds. When the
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
                <li>How long price stayed below, and where the window closed</li>
                <li>Transaction checked with Solana RPC and linked to Solscan</li>
              </ul>
            </div>
            <div className="card stack verdict-list" data-reveal>
              <strong>The five verdicts</strong>
              {Object.entries(VERDICTS).map(([k, v]) => (
                <div key={k} className="verdict">
                  <span className={`badge ${k}`}>{k.replace(/_/g, " ")}</span>
                  <span className="muted">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="section">
          <div className="wrap faq">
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
        <p className="wrap hint" style={{ paddingBottom: 24 }}>
          Example data: {fx.pool.name} pool {fx.pool.address}, window from {utc(fx.start)}, captured {fx.capturedAt.slice(0, 10)}.{" "}
          {r.depth ? `${usd(r.depth.usd)} traded at or below the stop after the first touch.` : null}
        </p>
      </main>
      </ViewTransition>
      <Footer />
    </>
  );
}
