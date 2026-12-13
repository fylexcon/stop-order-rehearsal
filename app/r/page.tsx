import type { Metadata } from "next";
import { cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { Header, Footer, PoweredBy } from "../components/site";
import { Count } from "../components/motion";
import { ReplayChart } from "../components/chart";
import { SolscanLinks } from "../components/solscan-links";
import { price, bps, pct, usd, utc } from "../components/format";
import type { Candle, Result } from "../components/rehearsal";
import { runQuery } from "@/lib/api-replay.mjs";
import { clientIp } from "@/lib/ratelimit.mjs";
import { explainVerdict, parsePositionUsd, shortfallRangeText, shortfallText } from "@/lib/replay.mjs";
import { isVerified } from "@/lib/share.mjs";
import { pickQuery } from "../site-url";

/** Gap text, or the range when several sells share the first slot. */
function gapText(r: Result) {
  const tie = r.print?.tie;
  return tie ? `${bps(tie.gapBpsMin)}–${bps(tie.gapBpsMax)}` : bps(r.print?.gapBps);
}

function gapShortfall(r: Result, positionUsd: number | null) {
  if (positionUsd == null || !r.print) return null;
  const tie = r.print.tie;
  return tie ? shortfallRangeText(tie.gapBpsMin, tie.gapBpsMax, positionUsd, "shortfall") : shortfallText(r.print.gapBps, positionUsd, "shortfall");
}

type SP = Promise<Record<string, string | string[] | undefined>>;

// The metadata and page must use the same replay and consume one live request.
const loadReplay = cache(async (qs: string) => {
  const ip = clientIp({ headers: await headers() });
  return qs
    ? runQuery(Object.fromEntries(new URLSearchParams(qs)), { ip })
    : { status: 400, body: { error: "This share link has no replay in it." } };
});

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const qs = new URLSearchParams(pickQuery(await searchParams)).toString();
  const { body } = await loadReplay(qs);
  const r: Result | undefined = body.result;
  const token = body.pool?.name?.split("/")[0].trim().toUpperCase() || "Solana pool";
  const verdict = r?.verdict.replace(/_/g, " ");
  const label = verdict && verdict[0].toUpperCase() + verdict.slice(1);
  const sell = r?.print ? ` · first sell${r.print.tie ? " range" : ""} ${gapText(r)} below stop` : "";
  const title = r ? `${token} · ${label}${sell} | Stop Rehearsal` : "Stop-loss replay | Stop Rehearsal";
  const description = r
    ? `${token} · ${label}. ${explainVerdict(r)} Replay the pool’s observed trades and hypothetical returns.`
    : "See what this stop-loss met on a real Solana pool, trade by trade.";
  return {
    title, description,
    alternates: { canonical: `/r?${qs}` },
    openGraph: { title, description, images: [`/api/og?${qs}`] },
    twitter: { title, description, card: "summary_large_image", images: [`/api/og?${qs}`] },
  };
}

export default async function SharePage({ searchParams }: { searchParams: SP }) {
  const q = pickQuery(await searchParams);
  const qs = new URLSearchParams(q).toString();
  const out = await loadReplay(qs);
  const r: Result | undefined = out.body?.result;
  const positionUsd = parsePositionUsd(q.size);
  const shortfall = r ? gapShortfall(r, positionUsd) : null;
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
            <header className="share-header">
              <p className="eyebrow">Shared rehearsal</p>
              <div className="share-title">
                <strong>{out.body.pool?.name}</strong>
                <span className={`badge ${r.verdict}`}>{r.verdict.replace(/_/g, " ")}</span>
              </div>
              <div className="hint">
                {utc(r.window?.from ?? out.body.input.start)} · {out.body.source.kind === "replay" ? "Recorded replay" : "Live data"} · 15m candles in USD
              </div>
              <h1>{explainVerdict(r, { positionUsd })}</h1>
              <SolscanLinks pool={out.body.pool?.address} mint={out.body.mint} tx={r.print?.tx} verified={isVerified(out.body)} />
            </header>
            <ReplayChart candles={out.body.candles as Candle[]} stop={r.stop} entry={r.entry} print={r.print} trigger={r.trigger} positionUsd={positionUsd} />
            <div className="metrics">
              <div className="metric"><div className="k">Stop</div><div className="v">{price(r.stop)}</div></div>
              <div className="metric"><div className="k">Window close</div><div className="v">{price(r.window?.close)}</div></div>
              <div className="metric"><div className="k">First sell ≤ stop</div><div className="v">{r.print?.tie ? `${price(r.print.tie.priceMin)}–${price(r.print.tie.priceMax)}` : price(r.print?.price)}</div></div>
              <div className="metric">
                <div className="k">Gap below stop</div>
                <div className="v"><Count value={gapText(r)} /></div>
                {shortfall ? <div className="hint">{shortfall}</div> : null}
              </div>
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
