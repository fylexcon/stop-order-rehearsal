import Link from "next/link";
import { Header, Footer, PoweredBy } from "./components/site";
import { ReplayChart } from "./components/chart";
import { FeedbackForm, SubscribeForm } from "./components/forms";
import { price, usd, bps, pct, utc } from "./components/format";
import { DEMO_DEFAULT, DEMOS } from "@/lib/api-replay.mjs";
import { replay, VERDICTS } from "@/lib/replay.mjs";
import { INTERVAL } from "@/lib/rehearse.mjs";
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

export default function Home() {
  const fx = DEMOS[DEMO_DEFAULT.id];
  const r = replay({
    candles: fx.candles,
    interval: INTERVAL,
    trades: fx.trades.filter((t: { t: number }) => t.t >= fx.start),
    tradesComplete: true,
    stop: DEMO_DEFAULT.stop,
    entry: DEMO_DEFAULT.entry,
  }) as unknown as Result;
  const candles = fx.candles.map((c: { t: number; o: number; h: number; l: number; c: number; v: number }) => [c.t, c.o, c.h, c.l, c.c, c.v]) as Candle[];
  const demoHref = `/app?demo=${DEMO_DEFAULT.id}&stop=${DEMO_DEFAULT.stop}&entry=${Number(DEMO_DEFAULT.entry.toPrecision(6))}`;

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="stack">
              <span className="eyebrow">For Solana spot traders</span>
              <h1>Rehearse your stop-loss before the market does.</h1>
              <p className="lead">
                Pick a token, a stop and a past window. Stop Rehearsal replays that pool&apos;s real trades and shows what your stop would have
                met: the first sell below it, the gap, the depth and whether price came back.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link className="btn primary" href="/app">
                  Replay a stop
                </Link>
                <Link className="btn" href={demoHref}>
                  See the FARTCOIN example
                </Link>
              </div>
              <div className="hint">
                Read-only. No wallet, no orders. <PoweredBy />
              </div>
            </div>
            <div className="card stack hero-card">
              <div className="verdict">
                <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
                <div>
                  <div style={{ fontWeight: 650 }}>{VERDICTS[r.verdict as keyof typeof VERDICTS]}</div>
                  <div className="hint">
                    {fx.pool.name} · 20 Nov 2026 · 10% stop · recorded replay
                  </div>
                </div>
              </div>
              <ReplayChart candles={candles} stop={r.stop} entry={r.entry} printT={r.print?.t} printPrice={r.print?.price} />
              <div className="metrics">
                <div className="metric">
                  <div className="k">First sell ≤ stop</div>
                  <div className="v">{price(r.print?.price)}</div>
                </div>
                <div className="metric">
                  <div className="k">Gap below stop</div>
                  <div className="v">{bps(r.print?.gapBps)}</div>
                </div>
                <div className="metric">
                  <div className="k">Hypothetical: stopped vs held</div>
                  <div className="v">
                    {pct(r.stoppedReturnPct)} / {pct(r.heldReturnPct)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="section">
          <div className="wrap">
            <h2>How it works</h2>
            <div className="steps">
              <div className="card">
                <div className="step-n">1</div>
                <h3>Pick the setup</h3>
                <p className="muted">A token mint or pool, your entry, a stop (price or % below entry) and a past window of 6 to 48 hours.</p>
              </div>
              <div className="card">
                <div className="step-n">2</div>
                <h3>Replay real trades</h3>
                <p className="muted">
                  We load the pool&apos;s 15-minute candles from CoinGecko, find the first candle that reached your stop, then pull the individual
                  trades in that candle.
                </p>
              </div>
              <div className="card">
                <div className="step-n">3</div>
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
            <div className="stack">
              <h2>Observed, not imagined</h2>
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
            <div className="card stack">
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
            <h2>FAQ</h2>
            {FAQ.map(([q, a]) => (
              <details key={q} className="card">
                <summary>{q}</summary>
                <div className="muted">{a}</div>
              </details>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="wrap two-col">
            <div className="card stack">
              <h3>Get updates</h3>
              <p className="muted">New pools, new verdict checks, and when alerts ship.</p>
              <SubscribeForm />
            </div>
            <div className="card stack" id="feedback">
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
      <Footer />
    </>
  );
}
