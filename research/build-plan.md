# Build plan: Stop-order Rehearsal

Approved by Selim on 10 Dec 2026. Feature freeze: 13 Dec 2026, 20:00 TR. The earlier Settlement Currency Check plan is superseded; its history is in git.

## What it does

A Solana spot holder picks a token (by mint) or a pool, an entry price and a stop price. The app replays a past window of that pool's real trades from CoinGecko. It shows what the stop would have met, then gives an honest, rule-based verdict.

## Observed vs modelled (the core rule)

Everything the app shows is one of two kinds. The UI labels each one.

**Observed (from CoinGecko onchain data for the named pool):**
- **Trigger candle:** the first OHLCV candle whose low is at or below the stop.
- **Trigger print:** the first sell trade in that candle priced at or below the stop, ordered by second and then Solana slot (CoinGecko `block_number`). Buys never qualify. Sells tied in the first slot are shown as a range; if the tie changes the verdict, the app abstains. Its time, slot, price and USD size.
- **Gap below stop:** (stop − trigger print price) / stop, in bps. This is "slippage versus the trigger" if the order had filled at that print. It is not a claim that it would have.
- **Depth below stop:** USD volume and number of trades priced at or below the stop, from the trigger print to the end of that candle.
- **Wick or not:** the minutes the pool's candle closes stayed at or below the stop, and the session close vs the stop and the entry.
- **Proof on Solana:** the trigger print's transaction, read with RPC `getTransaction`. The app checks that it succeeded and that the pool account appears in it, then links to Solscan.

**Modelled (labelled "today, not historical"):**
- A current Jupiter sell quote at the user's size, with its own timestamp. It shows today's price impact. It cannot recreate the depth that existed at the trigger.

## Verdict categories (fixed rules, each with a fixture test)

| Verdict | Rule |
|---|---|
| `no_touch` | No candle low at or below the stop in the window |
| `wick_only` | Touched, but at most 2 candle closes at or below the stop, and the window closes above the stop |
| `gap_through` | The trigger print, or the first candle open after the touch, is ≥ 300 bps below the stop |
| `clean_stop_out` | Touched, and the window closes at or below the stop (or the closes stayed below for > 2 candles) |
| `abstain` | Trades missing or incomplete for the trigger candle, too few candles, or the pool does not match the mint |

`gap_through` is checked before `wick_only` and `clean_stop_out`. Thresholds live in one constants file, and tests pin them.

## Honest limits (shown in the FAQ and next to every verdict)

- A candle low set by one tiny print does not prove a keeper or exchange would have triggered your order.
- One pool, not the whole market. Other pools or RFQ venues may have traded differently.
- CoinGecko's trade feed for a window may be capped. When pages are incomplete, the app abstains.
- Not financial advice. No order placement, no custody, no signing.

## Stack and layout

Next.js 16 (App Router) + TypeScript, mirroring `../longtail-analytics`. Pure logic lives in `lib/*.mjs` with `node --test`.

- `lib/replay.mjs`: trigger, gap, depth, verdict (pure, fixture-tested).
- `lib/coingecko.mjs`: server-only client: pool by mint, OHLCV, trades around the trigger. Caching and a credit counter.
- `lib/solana.mjs`: RPC `getTransaction` check.
- `lib/feedback.mjs`: validation, honeypot, rate limit, GitHub issue.
- `app/page.tsx`: landing page. `app/app/page.tsx`: the tool. `app/r/[id]`: share page with an OG image.
- `app/api/replay`, `app/api/feedback`, `app/api/quote`: thin route wrappers.
- `data/fixtures/`: committed replay of the FARTCOIN 20 Nov session (trades/range verified available, 10 Dec).

## Milestones (each reported with test count and SHA)

1. **Core math with tests**: `npm test` green. Target 11 Dec 00:00 TR.
2. **App working locally**: `/app` runs a live replay plus the fixture fallback. Target 11 Dec 14:00.
3. **Landing page, FAQ, feedback and share pages.** Target 12 Dec 18:00.
4. **Deploy-ready**: link-crawl test, README, `.env.example`. Target 13 Dec 12:00. Needs a GitHub remote and a Vercel project from Selim.

Cut first if late: OG images, then the live Jupiter quote, then the RPC proof panel. The core replay and verdict are never cut.
