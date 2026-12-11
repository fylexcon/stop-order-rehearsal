import type { Metadata } from "next";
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
      <main className="wrap replay-workspace">
        <header className="workspace-heading">
          <p className="eyebrow">Solana spot replay</p>
          <h1>Replay a stop</h1>
          <p>Set a past window or start with a recorded example.</p>
        </header>
        <Rehearsal initial={initial} demos={DEMO_PRESETS} />
      </main>
      <Footer />
    </>
  );
}
