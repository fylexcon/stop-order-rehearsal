import type { Metadata } from "next";
import { ViewTransition } from "react";
import { Header, Footer } from "../components/site";
import { Rehearsal, type Query } from "../components/rehearsal";
import { DEMO_PRESETS } from "@/lib/api-replay.mjs";
import { customSettings } from "@/lib/settings.mjs";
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
      </main>
      </ViewTransition>
      <Footer />
    </>
  );
}
