import { ImageResponse } from "next/og";
import { Logo } from "../../components/site";
import { runQuery } from "@/lib/api-replay.mjs";
import { coverageNote, price as fmt, parsePositionUsd, shortfallRangeText, shortfallText, verdictReason } from "@/lib/replay.mjs";
import { pickQuery } from "../../site-url";
import { clientIp } from "@/lib/ratelimit.mjs";
import { isVerified, SOLANA_BADGE } from "@/lib/share.mjs";

export const dynamic = "force-dynamic";

const COLORS: Record<string, string> = {
  no_touch: "#21694f",
  wick_only: "#8a5a00",
  gap_through: "#c9321d",
  clean_stop_out: "#c9321d",
  abstain: "#5d5b53",
};

export async function GET(request: Request) {
  const q = pickQuery(Object.fromEntries(new URL(request.url).searchParams));
  let verdict = "solana_stop-loss_replay";
  let title = "Rehearse your stop.";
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
        title = verdictReason(r);
        const from = r.window?.from ?? out.body.input.start;
        pool = `${out.body.pool?.name ?? "Pool"} · ${new Date(from * 1000).toISOString().slice(0, 10)}`;
        const tie = r.print?.tie;
        const gap = tie ? `${tie.gapBpsMin.toFixed(1)}–${tie.gapBpsMax.toFixed(1)}` : r.print?.gapBps?.toFixed(1);
        const positionUsd = parsePositionUsd(q.size);
        const sf = positionUsd != null && r.print
          ? tie
            ? shortfallRangeText(tie.gapBpsMin, tie.gapBpsMax, positionUsd)
            : shortfallText(r.print.gapBps, positionUsd)
          : null;
        const sell = tie ? `${fmt(tie.priceMin)}–${fmt(tie.priceMax)}` : fmt(r.print?.price);
        lines = [
          `Stop ${fmt(r.stop)}${r.entry ? ` · entry ${fmt(r.entry)}` : ""}`,
          r.print ? `First sell at or below stop: ${sell} (${gap} bps below${sf ? ` · ${sf}` : ""})` : "First sell at or below the stop unavailable",
          ...[coverageNote(r, { short: true })].filter((l): l is string => !!l),
        ];
        verified = isVerified(out.body);
        cacheControl = "public, max-age=3600";
      }
    } catch {
      /* fall back to the generic card */
    }
  }
  const color = COLORS[verdict] ?? "#c9321d";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f7f5ed", color: "#191a19", borderTop: "12px solid #c9321d", padding: 52, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700 }}>
          <Logo size={40} />
          Stop Rehearsal
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex" }}>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color, border: `2px solid ${color}`, borderRadius: 6, padding: "6px 20px" }}>
              {verdict.replace(/_/g, " ")}
            </div>
          </div>
          <div style={{ fontSize: title.length > 95 ? 37 : title.length > 35 ? 49 : 78, letterSpacing: -1.8, fontWeight: 800, lineHeight: 1.1, maxWidth: 1080 }}>{title}</div>
          <div style={{ fontSize: 28, color: "#5d5b53" }}>{pool}</div>
          {lines.map((l) => (
            <div key={l} style={{ fontSize: l.length > 75 ? 22 : 28, color: "#3e403c" }}>
              {l}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "2px dashed #b9b6aa", paddingTop: 16, fontSize: 22, color: "#5d5b53" }}>
          <div>{verified ? `Powered by CoinGecko API · ${SOLANA_BADGE}` : "Powered by CoinGecko API"}</div>
          <div>Not financial advice</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": cacheControl } },
  );
}
