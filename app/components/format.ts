export { price } from "@/lib/replay.mjs";

export function usd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 });
}

export function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  // Round first so tiny values read "0.00%", not "+0.00%" or "-0.00%".
  const r = Number(n.toFixed(2)) || 0;
  return (r > 0 ? "+" : "") + r.toFixed(2) + "%";
}

export function bps(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toFixed(1) + " bps";
}

export function utc(t: number | null | undefined): string {
  if (t == null) return "—";
  return new Date(t * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function short(s: string | null | undefined, n = 4): string {
  if (!s) return "—";
  return s.length <= n * 2 + 1 ? s : `${s.slice(0, n)}…${s.slice(-n)}`;
}
