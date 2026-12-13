// Shared by the quote controls and server. Native SOL uses Jupiter's wrapped SOL mint.
export const outputs = {
  USDC: { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
  SOL: { mint: "So11111111111111111111111111111111111111112", decimals: 9 },
};

export function compareStop(fill, stop) {
  if (fill == null) return "USD comparison unavailable.";
  const difference = (fill / stop - 1) * 100;
  if (Math.abs(difference) < 0.005) return "About the same as your stop.";
  return `${Math.abs(difference).toFixed(2)}% ${difference < 0 ? "below" : "above"} your stop.`;
}

/** Plain-words sign cue for Jupiter Swap V2 signed priceImpact (%). */
export function describeImpact(impact) {
  if (impact == null || !Number.isFinite(impact)) return null;
  if (Math.abs(impact) < 0.005) return "At reference price";
  return impact < 0 ? "Cost to you (worse than reference)" : "Better than reference price";
}
