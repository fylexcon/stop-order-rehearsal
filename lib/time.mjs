// Date helpers shared by the app form. Pure, no I/O.

/** datetime-local value (UTC) for a unix time, or "" if it isn't a valid time. */
export function toLocalInput(unix) {
  if (unix === null || unix === undefined || unix === "") return "";
  const d = new Date(Number(unix) * 1000);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 16) : "";
}

/** Unix seconds for a datetime-local value read as UTC, or "" if it isn't valid. */
export function fromLocalInput(s) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(s))) return "";
  const ms = Date.parse(`${s}:00Z`);
  return Number.isFinite(ms) ? String(Math.floor(ms / 1000)) : "";
}
