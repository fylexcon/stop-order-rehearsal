/** Translate a form response, including proxy errors that may not be JSON.
 * @returns {Promise<{kind: "ok" | "err" | "closed", text: string, retryAt?: number}>}
 */
export async function formResponse(response, { success, opensSoon, now = Date.now() }) {
  if (response.status === 503) return { kind: "closed", text: opensSoon };
  if (response.ok) return { kind: "ok", text: success };
  if (response.status === 429) {
    const header = response.headers.get("retry-after");
    const time = /^\d+$/.test(header ?? "") ? now + Number(header) * 1000 : Date.parse(header ?? "");
    const retryAt = Number.isFinite(time) ? Math.max(now, time) : now + 60_000;
    const seconds = Math.ceil((retryAt - now) / 1000);
    const wait = seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds} sec`;
    return { kind: "err", text: seconds ? `Too many submissions. Try again in ${wait}.` : "Too many submissions. Try again shortly.", retryAt };
  }
  const data = await response.json().catch(() => null);
  return { kind: "err", text: typeof data?.error === "string" ? data.error : "Something went wrong. Please try again." };
}
