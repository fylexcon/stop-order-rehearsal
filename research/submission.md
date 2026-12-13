# Stop-order Rehearsal submission

**Live app:** https://stoprehearsal.vercel.app/  
**Repository:** https://github.com/fylexcon/stop-order-rehearsal  
**Server-rendered replays** · [FARTCOIN, wick only (39.4 bps)](https://stoprehearsal.vercel.app/r?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333) · [Chadmas, gap through (415.8 bps)](https://stoprehearsal.vercel.app/r?demo=chadmas-gap-2026-12-08&stop=0.000264058&entry=0.000269551)

**Screenshots:** [Landing](../docs/screenshots/landing.png) · [App](../docs/screenshots/app.png) · [Share page](../docs/screenshots/share.png) · [OG card](../docs/screenshots/og-card.png)

## Superteam Earn description

A stop-loss on a long-tail Solana token is a guess: you don't know if your level would have caught a brief wick, held through a real breakdown, or been skipped by a gap. Stop-order Rehearsal replays a past window of one pool's real CoinGecko on-chain candles and trades against your stop. It shows the first sell that actually printed at or below it (ordered by Solana slot), and gives a fixed-rule verdict: `no_touch`, `wick_only`, `gap_through`, `clean_stop_out`, or `abstain` when the data can't support an honest answer.

On the recorded `FARTCOIN` session (window from `2026-11-20 12:00 UTC`, stop `$0.07284`, 10% under the open), the 15-minute candle at `2026-11-21 04:00 UTC` dipped to `$0.07189`. Four sells printed at `04:07:40 UTC`; ordered by slot, the first at or below the stop was `$299.74` at `$0.0725532` in slot `471999246` (`39.38 bps` under the stop). Price closed at or below the stop only once and ended the window above it, so the verdict is **wick only**. On `Chadmas` (`2026-12-08`, stop `$0.000264058`), the first sell at or below the stop was a `$654.05` print at `$0.00025308`, already `415.75 bps` under the stop. That is a **gap through**: the first sell at or below the stop was already more than 300 bps under it. [Recorded fixtures](../data/fixtures/) · [Replay math](../lib/replay.mjs)

Every number is labelled observed (CoinGecko candles and trades for the named pool) or hypothetical (return if held vs return at the first sell). Only sells count: a buy at or below the stop is shown as a touch, never as a stop-out. When several sells share the first Solana slot, the app shows the range, and abstains if the verdict depends on their unpublished order. The first sell's transaction is read with Solana RPC `getTransaction`, checked for success, pool membership and a matching slot, and linked to Solscan. The app never claims your order would have filled, and it abstains when the trade feed for the trigger candle is incomplete. [Setup and methodology](../README.md) · [Build plan](build-plan.md)

Two things make it personal and fast. **Your wallet** reads any Solana address (pasted, or the public key Phantom shares on connect) with Solana RPC, prices each token with one CoinGecko `tokens/multi` call, and puts a one-click 5%, 10% or 20% stop replay next to every priced holding; nothing is signed. For the five largest priced holdings it also shows which 5%, 10% and 20% stops were touched in the last 24 hours, from CoinGecko's 15-minute candles. The **stop ladder** under every replay runs the same window at 2%, 5%, 10%, 15%, 20% and 30% stops, so you can see which distance only wicked and which one held through a breakdown before you pick one. The [study](https://stoprehearsal.vercel.app/study) backs this with 15,532 overlapping 24-hour windows on 18 Solana pools: a 5% stop was touched in 29.6% of windows, a 10% stop in 13.4%, and a 30% stop in 0.6%.

## Superteam Earn form fields

- **Project name and one-line pitch:** **Stop-order Rehearsal** — Replay your stop-loss against a past window of a Solana pool's real trades and get an honest verdict: wick, gap through, clean stop-out, or not enough data.
- **What role does CoinGecko API play in your project?** CoinGecko Pro's on-chain endpoints are the whole data layer. `/onchain/networks/solana/tokens/{mint}/pools` resolves a mint to the highest-reserve pool on its first page where the mint is the base token (share links then pin that pool). `/pools/{pool}/ohlcv/minute?aggregate=15&token={mint}` gives the 15-minute candles that find the trigger candle and count closes at or below the stop. `/pools/{pool}/trades/range` (up to 3 pages of 300, fetched only for the trigger candle) gives the first sell at or below the stop (ordered by `block_number`), the gap in bps and the USD sell volume below the stop. An uncached replay uses two calls plus up to three trade pages when the stop is touched. The wallet page prices up to 30 held mints in one `/onchain/networks/solana/tokens/multi/{mints}` call, cached for five minutes.
- **How does your project use Solana?** The wallet page reads a holder's balances straight from Solana RPC: `getBalance` for SOL and `getTokenAccountsByOwner` (jsonParsed) for both the SPL Token and Token-2022 programs, with an optional Phantom connect that only shares the public key. The app links the pool, mint and first sell transaction to Solscan. For a unique first sell, it calls Solana mainnet `getTransaction`. The share card only says “Transaction and pool checked on Solana” if the transaction succeeded, the pool account appears in its keys and the slot matches CoinGecko’s `block_number`. CoinGecko supplies trade prices and sizes.
- **Feedback on building with CoinGecko API:** `trades/range` with `next_cursor` makes historical replays possible on long-tail pools that have no centralized-exchange history. Per-trade `price_from_in_usd` / `price_to_in_usd` lets us read the token's own side without re-pricing. The page cap is the honest limit: when the trigger candle has more trades than three pages, we abstain instead of guessing. `block_number` lets us order same-second trades; a published intra-block index would remove the remaining same-slot ties. A documented maximum range per call would help plan paging.

## Demo script (2:55)

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:20 | Open `https://stoprehearsal.vercel.app/`. Show the FARTCOIN trace and the hero figures. Point to **Powered by CoinGecko**. | "A brief wick and a gap through a stop can look the same on a chart. Stop-order Rehearsal replays a Solana pool's real CoinGecko trades against your stop before you set it." |
| 0:20–0:55 | Click **Your wallet**, then **Use my wallet's address** (Phantom shares only the public key). Point at the priced holdings, then click **Rehearse 10% stop** on one of them. | "Start from what you hold. The app reads this wallet's balances from Solana RPC, SPL and Token-2022, prices them in one CoinGecko call, and nothing is signed. The card on top shows which 5, 10 and 20 percent stops were touched in the last 24 hours. One click replays a 10% stop on this token over the last 24 hours of real trades." |
| 0:55–1:30 | On the live replay, point at the stop line, the trigger candle, the first sell and the verdict, then open the **Solana RPC result** panel and its Solscan link. | "The app finds the candle that crossed the stop, pulls only that candle's trades, and orders sells by Solana slot. This is the first sell at or below the stop, how far under it printed, and the verdict. The first sell's transaction is read from Solana RPC: success, slot and pool all match." |
| 1:30–2:05 | Scroll to **Stop ladder**. Point at the rungs: which were touched, closes at or below, how each ended. Click **Replay** on a wider rung. | "Which distance should I use? The ladder runs the same window at six stops. Two percent was hit and stayed under for hours; ten percent only wicked once and recovered; twenty was never touched. Click a rung to replay it." Read the real rungs for the token on screen; do not script numbers ahead. |
| 2:05–2:30 | Open **Study**. Point at the six-distance table, then the per-pool table. | "This isn't one lucky chart. Across 18 Solana pools and 15,532 day-long windows, a 5% stop was touched in 29.6% of windows, a 10% stop in 13.4%, and a 30% stop in 0.6%. Every row links to the pool on Solscan and downloads as CSV." |
| 2:30–2:45 | Back in the app, pick **Chadmas · gap through**. Point at 415.75 bps. | "And when the tape gaps, it says so: on Chadmas the first sell was already 416 basis points under the stop. When the data can't support an answer, it abstains instead of guessing." |
| 2:45–2:55 | Show the share page and the live URL. | "Every replay has a share page. 115 unit tests and 12 production link tests. Not financial advice; it places no orders and holds no keys. stoprehearsal.vercel.app." |

Recording fallback: if the live replay is slow or rate-limited while recording, both recorded demos run with zero CoinGecko calls (the FARTCOIN demo also shows the full stop ladder), and `npm run build && npm start` runs the same app locally. [README](../README.md) · [Fixtures](../data/fixtures/)

## Judge questions

**Isn't this just a backtester?** No. A strategy backtester runs entry/exit rules over candles. Stop-order Rehearsal takes one stop level and asks what the tape actually offered at that price: the first real sell at or below it, how far under it was, and how much was sold below it. It answers with a fixed, test-pinned rule, and it abstains when data is missing. [Replay math](../lib/replay.mjs) · [Tests](../lib/replay.test.mjs)

**How is it different from exit-slippage tools?** Exit-slippage and exit-ladder tools model today's depth for a size you might sell. Stop-order Rehearsal uses past prints from the pool's own trade history at the moment a stop would have triggered, and it keeps observed and hypothetical numbers apart. [Whitespace check](whitespace.md)

**Why Solana?** Long-tail Solana tokens trade on AMM pools with no order book and no exchange-side stop orders. Stops there are run by keepers or bots against on-chain prints, so the on-chain trade tape is the right thing to rehearse against, and the first sell’s transaction can be checked with `getTransaction`. [Solana check](../lib/solana.mjs)

**What does CoinGecko give you beyond an RPC node?** Pool discovery by mint, USD-priced 15-minute OHLCV, and a paged, USD-priced historical trade feed per pool. Building that from raw RPC would mean decoding every swap of every AMM program. [Data layer](../lib/coingecko.mjs)

**Would anyone use it after the hackathon?** Spot holders of long-tail tokens and the bots that run stops for them need to know whether a level gets wicked or gapped. Repeated use is a hypothesis we're testing through the in-app feedback form, not proven demand.

## Submission checklist

- [x] Live site on `https://stoprehearsal.vercel.app/`: `/`, `/app`, `/r`, `/api/og`, 404, live non-demo replay with Solana proof, `375px` mobile.
- [x] `RESEND_API_KEY`, `FEEDBACK_TO_EMAIL` and `RESEND_AUDIENCE_ID` are set on Vercel for production and preview; send one test message from the live form after merging.
- [ ] Record the demo video (`<= 3 min`), upload public/unlisted, and add the link to `README.md` and this file.
- [ ] Before making the repository public (freeze `13 Dec 20:00 TR`): full git-history secret scan, then confirm with Selim.
- [ ] Fresh-clone check (`git clone` -> `npm install` -> `npm test` -> `npm run build` -> `npm start`) following `README.md`.
- [ ] Submit the Superteam Earn entry (by `15 Dec 22:00 TR`).
