import { DEMO_DEFAULT, DEMOS } from "@/lib/api-replay.mjs";
import { replay } from "@/lib/replay.mjs";
import { INTERVAL } from "@/lib/rehearse.mjs";
import type { Candle, Result } from "./components/rehearsal";

export function recordedReplay(preset: typeof DEMO_DEFAULT) {
  const fx = DEMOS[preset.id];
  const result = replay({
    candles: fx.candles,
    interval: INTERVAL,
    trades: fx.trades.filter((t: { t: number }) => t.t >= fx.start),
    tradesComplete: true,
    stop: preset.stop,
    entry: preset.entry,
    from: fx.start,
    to: fx.start + fx.hours * 3600,
  }) as unknown as Result;
  const href = `/app?demo=${preset.id}&stop=${preset.stop}&entry=${Number(preset.entry.toPrecision(6))}&size=1000`;
  const candles = fx.candles.map((c: { t: number; o: number; h: number; l: number; c: number; v: number }) => [c.t, c.o, c.h, c.l, c.c, c.v]) as Candle[];
  return { fx, result, href, candles };
}
