import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Header, Footer, PoweredBy } from "../components/site";
import { ReplayChart } from "../components/chart";
import { price, bps, pct, usd, utc } from "../components/format";
import type { Candle, Result } from "../components/rehearsal";
import { runQuery } from "@/lib/api-replay.mjs";
import { clientIp } from "@/lib/ratelimit.mjs";
import { RULES, VERDICTS } from "@/lib/replay.mjs";
import { pickQuery } from "../site-url";

/** Gap text, or the range when several sells share the first slot. */
function gapText(r: Result) {
  const tie = r.print?.tie;
  return tie ? `${bps(tie.gapBpsMin)}–${bps(tie.gapBpsMax)}` : bps(r.print?.gapBps);
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const qs = new URLSearchParams(pickQuery(await searchParams)).toString();
  return {
    title: "A stop-loss replay · Stop Rehearsal",
    description: "See what this stop-loss met on a real Solana pool, trade by trade.",
    openGraph: { images: [`/api/og?${qs}`] },
    twitter: { card: "summary_large_image", images: [`/api/og?${qs}`] },
  };
}

export default async function SharePage({ searchParams }: { searchParams: SP }) {
  const q = pickQuery(await searchParams);
  const qs = new URLSearchParams(q).toString();
  const ip = clientIp({ headers: await headers() });
  const out = Object.keys(q).length ? await runQuery(q, { ip }) : { status: 400, body: { error: "This share link has no replay in it." } };
  const r: Result | undefined = out.body?.result;
  return (
    <>
      <Header />
      <main className="wrap shared-replay" id="main">
        {out.status !== 200 || !r ? (
          <div className="card stack">
            <h1 style={{ margin: 0 }}>This replay couldn&apos;t load</h1>
            <p className="muted">{out.body?.error ?? "Unknown error."}</p>
            <Link className="btn primary" href="/app">
              Open the app
            </Link>
          </div>
        ) : (
          <div className="card stack">
            <div className="verdict">
              <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
              <div>
                <h1 style={{ margin: 0, fontSize: 26 }}>{r.verdict === "gap_through" && r.print
                  ? `${r.print.tie ? "First qualifying sell range" : "First qualifying sell"}: ${gapText(r)} below stop`
                  : VERDICTS[r.verdict]}</h1>
                {r.verdict === "gap_through" && (
                  <p className="gap-rule">A gap-through means the first sell at or below the stop, or the opening price of the trigger candle, was at least {RULES.GAP_THROUGH_BPS} bps below the stop.</p>
                )}
                <div className="hint">
                  {out.body.pool?.name} · window from {utc(r.window?.from)} · {out.body.source.kind === "replay" ? "recorded replay" : "live data"}
                </div>
              </div>
            </div>
            <ReplayChart candles={out.body.candles as Candle[]} stop={r.stop} entry={r.entry} printT={r.print?.t} printPrice={r.print?.price} />
            <div className="metrics">
              <div className="metric"><div className="k">Stop</div><div className="v">{price(r.stop)}</div></div>
              <div className="metric"><div className="k">First sell ≤ stop</div><div className="v">{r.print?.tie ? `${price(r.print.tie.priceMin)}–${price(r.print.tie.priceMax)}` : price(r.print?.price)}</div></div>
              <div className="metric"><div className="k">Gap below stop</div><div className="v">{gapText(r)}</div></div>
              <div className="metric"><div className="k">Sell volume ≤ stop</div><div className="v">{usd(r.depth?.sellUsd)}</div></div>
              <div className="metric"><div className="k">Hypothetical: stopped vs held</div><div className="v">{r.stoppedReturnRange ? `${pct(r.stoppedReturnRange[0])} to ${pct(r.stoppedReturnRange[1])}` : pct(r.stoppedReturnPct)} / {pct(r.heldReturnPct)}</div></div>
            </div>
            {r.print?.tie ? <p className="hint">{r.print.tie.count} sells could have come first. The prices and returns show the range.</p> : null}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <Link className="btn primary" href={`/app?${qs}`}>
                Open this replay in the app
              </Link>
              <Link className="btn" href="/app">
                Try your own stop
              </Link>
              <PoweredBy />
            </div>
            <p className="hint">
              Observed trades for one pool and one window; the returns are hypothetical arithmetic on those prices. Not a fill guarantee. Not
              financial advice.
            </p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
