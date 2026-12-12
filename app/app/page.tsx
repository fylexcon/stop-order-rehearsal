import type { Metadata } from "next";
import { ViewTransition } from "react";
import { Header, Footer } from "../components/site";
import { Rehearsal, type Query } from "../components/rehearsal";
import { DEMO_PRESETS } from "@/lib/api-replay.mjs";
import { customSettings } from "@/lib/settings.mjs";
import { study } from "@/lib/study.mjs";
import { pickQuery } from "../site-url";

export const metadata: Metadata = {
  title: "Replay a stop · Stop Rehearsal",
  description: "Replay a stop-loss against a Solana pool's real CoinGecko trades.",
};

export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query: Query = pickQuery(await searchParams);
  const initial = query.demo ? query : { ...customSettings(query), ...query };
  return (
    <>
      <Header workspace />
      <ViewTransition enter="page-in" exit="page-out" default="none">
      <main className="wrap replay-workspace" id="main">
        <header className="workspace-heading">
          <div>
            <p className="eyebrow">Replay workspace</p>
            <h1>Test your stop.</h1>
          </div>
        </header>
        <Rehearsal initial={initial} demos={DEMO_PRESETS} />
        <section className="card stack stop-study" aria-labelledby="study-title">
          <div className="result-caption">
            <div>
              <h2 id="study-title">A 10% stop across {study.pools} Solana pools</h2>
              <div className="hint">CoinGecko · 15-minute candles · 10 days ending Dec 10, 2026 at 12:00 UTC</div>
            </div>
            <a className="btn" href="/study.csv" download>Download CSV</a>
          </div>
          <div className="metrics">
            <div className="metric">
              <strong className="num">{study.touchRate}</strong>
              <div>of 24-hour windows touched the stop</div>
            </div>
            <div className="metric">
              <strong className="num">{study.recoveryRate}</strong>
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
