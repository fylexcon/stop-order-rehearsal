import type { Metadata } from "next";
import { ViewTransition } from "react";
import Link from "next/link";
import { Header, Footer, PoweredBy } from "../components/site";
import { Rehearsal, type Query } from "../components/rehearsal";
import { headers } from "next/headers";
import { clientIp } from "@/lib/ratelimit.mjs";
import { recordedReplay } from "../recording";
import { ReplayChart } from "../components/chart";
import { Count } from "../components/motion";
import { price, usd } from "../components/format";
import { DEMO_DEFAULT, DEMO_PRESETS, runQuery } from "@/lib/api-replay.mjs";
import { customSettings } from "@/lib/settings.mjs";
import { study } from "@/lib/study.mjs";
import { RULES } from "@/lib/replay.mjs";
import { pickQuery } from "../site-url";

export const metadata: Metadata = {
  title: "Replay a stop · Stop Rehearsal",
  description: "Replay a stop-loss against a Solana pool's real CoinGecko trades.",
};

export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query: Query = pickQuery(await searchParams);
  const initial = query.demo ? query : { ...customSettings(query), ...query };
  const result = initial.demo || initial.mint || initial.pool
    ? await runQuery(initial, { ip: clientIp({ headers: await headers() }) })
    : null;
  return (
    <>
      <Header workspace />
      <ViewTransition enter="page-in" exit="page-out" default="none">
      <main className="wrap replay-workspace" id="main">
        <header className="workspace-heading">
          <div>
            <p className="eyebrow">Replay workspace</p>
            <h1>Test your <em>stop.</em></h1>
          </div>
          <PoweredBy />
        </header>
        <details className="workspace-glossary">
          <summary>Quick glossary · bps, wick, gap and slippage</summary>
          <dl>
            <div>
              <dt>bps</dt>
              <dd>Basis points measure small price differences. 100 bps equals 1%.</dd>
            </div>
            <div>
              <dt>Wick</dt>
              <dd>Price touches or dips below your stop, then recovers. Here that means at most {RULES.WICK_MAX_CLOSES_BELOW} candles close at or below the stop and the window ends above it.</dd>
            </div>
            <div>
              <dt>Gap</dt>
              <dd>How far below your stop the first qualifying sell printed. At {RULES.GAP_THROUGH_BPS} bps or more, or if the trigger candle opened that far below, the replay calls it a gap through.</dd>
            </div>
            <div>
              <dt>Slippage</dt>
              <dd>The difference between the price you expected and the price you actually got.</dd>
            </div>
          </dl>
        </details>
        <p className="wallet-cta"><Link className="text-link" href="/wallet">Rehearse the tokens you hold <span aria-hidden="true">→</span></Link></p>
        <Rehearsal key={JSON.stringify(query)} initial={initial} response={result?.body} demos={DEMO_PRESETS} example={<Sample />} />
        <section id="study" className="card stack stop-study" aria-labelledby="study-title">
          <div className="result-caption">
            <div>
              <h2 id="study-title">A 10% stop across {study.pools} Solana pools</h2>
              <div className="hint">CoinGecko · 15-minute candles · 10 days ending Dec 10, 2026 at 12:00 UTC</div>
            </div>
            <div className="study-actions">
              <Link className="btn" href="/study">View all {study.pools} pools</Link>
              <a className="btn" href="/study.csv" download>Download CSV</a>
            </div>
          </div>
          <div className="metrics">
            <div className="metric">
              <strong className="num"><Count value={study.touchRate} /></strong>
              <div>of 24-hour windows touched the stop</div>
            </div>
            <div className="metric">
              <strong className="num"><Count value={study.recoveryRate} /></strong>
              <div>of touched windows closed back above it</div>
            </div>
          </div>
          <div className="hint">
            Each figure is a median of pool rates. Recovery includes only the {study.touchedPools} pools with a touch.
            Windows overlap. Any low at least 10% below the starting price counts, even without a confirmed sell.
            A recovery can include a longer dip than a “wick only” replay.
          </div>
        </section>
      </main>
      </ViewTransition>
      <Footer />
    </>
  );
}


function Sample() {
  const { result, candles, fx } = recordedReplay(DEMO_DEFAULT);
  return (
    <div className="sample-card stack">
      <div className="result-caption">
        <div>
          <p className="eyebrow">Recorded example</p>
          <h2>{fx.pool.name}</h2>
          <div className="hint">{new Date(fx.start * 1000).toISOString().slice(0, 10)} · 15m closes in USD</div>
        </div>
        <span className={`badge ${result.verdict}`}>{result.verdict.replace(/_/g, " ")}</span>
      </div>
      <ReplayChart candles={candles} stop={result.stop} entry={result.entry} trigger={result.trigger} print={result.print} variant="trace" />
      <div className="metrics">
        <div className="metric"><div className="k">Stop</div><div className="v">{price(result.stop)}</div></div>
        <div className="metric"><div className="k">First sell</div><div className="v">{price(result.print?.price)}</div></div>
        <div className="metric"><div className="k">Sell size</div><div className="v">{usd(result.print?.usd)}</div></div>
      </div>
    </div>
  );
}
