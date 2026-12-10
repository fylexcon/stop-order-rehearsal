import { ImageResponse } from "next/og";
import { runQuery } from "@/lib/api-replay.mjs";
import { VERDICTS } from "@/lib/replay.mjs";
import { pickQuery } from "../../site-url";
import { clientIp } from "@/lib/ratelimit.mjs";
import { isVerified } from "@/lib/share.mjs";

export const dynamic = "force-dynamic";

const COLORS: Record<string, string> = {
  no_touch: "#2fd08a",
  wick_only: "#ffb020",
  gap_through: "#ff5c63",
  clean_stop_out: "#ff5c63",
  abstain: "#8796a6",
};

function fmt(p?: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return p >= 1 ? `$${p.toFixed(4)}` : `$${p.toPrecision(5)}`;
}

export async function GET(request: Request) {
  const q = pickQuery(Object.fromEntries(new URL(request.url).searchParams));
  let verdict = "abstain";
  let title = "Rehearse your stop-loss before the market does.";
  let pool = "Solana pools · real trades";
  let lines: string[] = ["Replay a stop against a pool's real CoinGecko trades."];
  let verified = false;
  let cacheControl = "public, max-age=3600";
  if (Object.keys(q).length) {
    cacheControl = "no-store";
    try {
      const out = await runQuery(q, { ip: clientIp(request) });
      const r = out.body?.result;
      if (out.status === 200 && r) {
        verdict = r.verdict;
        title = VERDICTS[r.verdict as keyof typeof VERDICTS];
        pool = `${out.body.pool?.name ?? "Pool"} · ${new Date((r.window?.from ?? 0) * 1000).toISOString().slice(0, 10)}`;
        const tie = r.print?.tie;
        const gap = tie ? `${tie.gapBpsMin.toFixed(1)}–${tie.gapBpsMax.toFixed(1)}` : r.print?.gapBps?.toFixed(1);
        const sell = tie ? `${fmt(tie.priceMin)}–${fmt(tie.priceMax)}` : fmt(r.print?.price);
        lines = [
          `Stop ${fmt(r.stop)}${r.entry ? ` · entry ${fmt(r.entry)}` : ""}`,
          r.print ? `First sell at or below stop: ${sell} (${gap} bps below)` : "First sell at or below the stop unavailable",
        ];
        verified = isVerified(out.body);
        cacheControl = "public, max-age=3600";
      }
    } catch {
      /* fall back to the generic card */
    }
  }
  const color = COLORS[verdict] ?? COLORS.abstain;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#070b10", color: "#eef3f8", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, border: "2px solid #2d3e50", display: "flex", alignItems: "center" }}>
            <div style={{ width: "100%", height: 4, background: "#ffb020" }} />
          </div>
          Stop Rehearsal
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex" }}>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color, border: `2px solid ${color}`, borderRadius: 999, padding: "6px 20px" }}>
              {verdict.replace(/_/g, " ")}
            </div>
          </div>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1, maxWidth: 1050 }}>{title}</div>
          <div style={{ fontSize: 28, color: "#8796a6" }}>{pool}</div>
          {lines.map((l) => (
            <div key={l} style={{ fontSize: 28, color: "#c4d0dc" }}>
              {l}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#8796a6" }}>
          <div>{verified ? "Powered by CoinGecko API · trade verified on Solana" : "Powered by CoinGecko API"}</div>
          <div>Not financial advice</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": cacheControl } },
  );
}
