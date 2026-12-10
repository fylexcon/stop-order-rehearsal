import type { Metadata } from "next";
import { Header, Footer } from "../components/site";
import { Rehearsal, type Query } from "../components/rehearsal";
import { DEMO_DEFAULT } from "@/lib/api-replay.mjs";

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
  const d = DEMO_DEFAULT;
  const demoDefault = {
    id: d.id,
    pool: d.pool,
    stop: String(d.stop),
    entry: String(Number(d.entry.toPrecision(6))),
    start: String(d.start),
    hours: String(d.hours),
  };
  return (
    <>
      <Header />
      <main className="wrap">
        <Rehearsal initial={initial} demoDefault={demoDefault} />
      </main>
      <Footer />
    </>
  );
}
