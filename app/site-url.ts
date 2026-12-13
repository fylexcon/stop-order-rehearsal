export const CANONICAL_URL = "https://stoprehearsal.vercel.app";

/** Canonical site URL for metadata and OG links. Override with NEXT_PUBLIC_SITE_URL (e.g. for local dev). */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  return explicit ? explicit.replace(/\/$/, "") : CANONICAL_URL;
}

export const SHARE_KEYS = ["mint", "pool", "stop", "stopPct", "entry", "start", "hours", "demo", "size"] as const;

export function pickQuery(sp: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of SHARE_KEYS) {
    const v = sp[k];
    if (typeof v === "string" && v.length > 0 && v.length < 100) out[k] = v;
  }
  return out;
}
