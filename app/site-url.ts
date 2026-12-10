export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const SHARE_KEYS = ["mint", "pool", "stop", "stopPct", "entry", "start", "hours", "demo"] as const;

export function pickQuery(sp: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of SHARE_KEYS) {
    const v = sp[k];
    if (typeof v === "string" && v.length > 0 && v.length < 100) out[k] = v;
  }
  return out;
}
