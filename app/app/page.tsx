import type { Metadata } from "next";
import { ViewTransition } from "react";
import { Header, Footer } from "../components/site";
import { Rehearsal, type Query } from "../components/rehearsal";
import { DEMO_PRESETS } from "@/lib/api-replay.mjs";

export const metadata: Metadata = {
  title: "Replay a stop · Stop Rehearsal",
  description: "Replay a stop-loss against a Solana pool's real CoinGecko trades.",
};

const KEYS = ["mint", "pool", "stop", "stopPct", "entry", "start", "hours", "demo"] as const;

export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const initial: Query = {};
  for (const k of KEYS) {
    const v = sp[k];
    if (typeof v === "string" && v.length < 100) initial[k] = v;
  }
  return (
    <>
      <Header />
      <ViewTransition enter="page-in" exit="page-out" default="none">
      <main className="wrap replay-workspace" id="main">
        <header className="workspace-heading">
          <div>
            <p className="eyebrow">Replay workspace</p>
            <h1>Test your stop.</h1>
          </div>
          <a className="text-link settings-link" href="#settings">Edit replay settings ↓</a>
        </header>
        <Rehearsal initial={initial} demos={DEMO_PRESETS} />
      </main>
      </ViewTransition>
      <Footer />
    </>
  );
}
