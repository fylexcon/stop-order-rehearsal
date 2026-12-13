// Stop ladder: how one window's candles treat several stop distances at once.
// Candle facts only (lows and closes). The full verdict still needs the first sell,
// so the ladder never labels a row "wick" or "gap"; it links to a full replay instead.

export const LADDER_PCTS = [2, 5, 10, 15, 20, 30];

/**
 * @param {[number, number, number, number, number, ...any[]][]} candles  [t, o, h, l, c]
 * @param {number} entry  price the distances are measured from
 * @returns {{ pct: number, stop: number, touched: boolean, firstTouch: number | null, closesBelow: number, endedBelow: boolean, deepestBps: number | null }[]}
 */
export function stopLadder(candles, entry, pcts = LADDER_PCTS) {
  if (!Array.isArray(candles) || !candles.length || !(entry > 0)) return [];
  const last = candles.at(-1)[4];
  return pcts.map((pct) => {
    const stop = entry * (1 - pct / 100);
    let firstTouch = null;
    let closesBelow = 0;
    let low = Infinity;
    for (const [t, , , l, c] of candles) {
      if (l <= stop && firstTouch === null) firstTouch = t;
      if (firstTouch !== null && c <= stop) closesBelow += 1;
      if (l < low) low = l;
    }
    const touched = firstTouch !== null;
    return {
      pct,
      stop,
      touched,
      firstTouch,
      closesBelow,
      endedBelow: last <= stop,
      deepestBps: touched ? ((stop - low) / stop) * 10_000 : null,
    };
  });
}
