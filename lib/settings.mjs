/** Start with a complete day of 15-minute candles, rounded down in UTC.
 * When leaving a recording, carry over only prices the user edited. */
export function customSettings({ entry, stop, stopPct } = {}, now = Date.now() / 1000) {
  const end = Math.floor(now / 900) * 900;
  return {
    start: String(end - 24 * 3600),
    hours: "24",
    entry: entry ?? "",
    ...(stop ? { stop } : { stopPct: stopPct || "10" }),
  };
}
