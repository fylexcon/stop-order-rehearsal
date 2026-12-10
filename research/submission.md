# Stop-order Rehearsal submission draft

**Live app:** https://stoprehearsal.vercel.app/  
**Repository:** https://github.com/fylexcon/stop-order-rehearsal  
**Demo video:** to be added after recording  
**Screenshots:** [Landing](../docs/screenshots/landing.png) · [App](../docs/screenshots/app.png) · [Share page](../docs/screenshots/share.png) · [OG card](../docs/screenshots/og-card.png)

## Superteam Earn description

A stop-loss on a long-tail Solana token is a guess: you don't know if your level would have caught a brief wick, held through a real breakdown, or been skipped by a gap. Stop-order Rehearsal replays a past window of one pool's real CoinGecko on-chain candles and trades against your stop. It shows the first trade that actually printed at or below it, and gives a fixed-rule verdict: `no_touch`, `wick_only`, `gap_through`, `clean_stop_out`, or `abstain` when the data can't support an honest answer.

On the recorded `FARTCOIN` session (window from `2026-11-20 12:00 UTC`, stop `$0.07284`, 10% under the open), the 15-minute candle at `2026-11-21 04:00 UTC` dipped to `$0.07189`. The first sell at or below the stop printed at `04:07:40 UTC` for `$605.88` at `$0.072467` (`51.19 bps` under the stop). Price closed below the stop only once and ended the window above it, so the verdict is **wick only**. On `Chadmas` (`2026-12-08`, stop `$0.000264058`), the first sell at or below the stop was a `$654.05` print at `$0.00025308`, already `415.75 bps` under the stop. That is a **gap through**: a fill near the stop price was not on offer. [Recorded fixtures](../data/fixtures/) · [Replay math](../lib/replay.mjs)

Every number is labelled observed (CoinGecko candles and trades for the named pool) or modelled (return if held vs return at the trigger print). The trigger print's transaction is read with Solana RPC `getTransaction`, checked for success and for the pool account, and linked to Solscan. The app never claims your order would have filled, and it abstains when the trade feed for the trigger candle is incomplete. [Setup and methodology](../README.md) · [Build plan](build-plan.md)

## Superteam Earn form fields

- **Project name and one-line pitch:** **Stop-order Rehearsal** — Replay your stop-loss against a past window of a Solana pool's real trades and get an honest verdict: wick, gap through, clean stop-out, or not enough data.
- **What role does CoinGecko API play in your project?** CoinGecko Pro's on-chain endpoints are the whole data layer. `/onchain/networks/solana/tokens/{mint}/pools` resolves a mint to its deepest pool. `/pools/{pool}/ohlcv/minute?aggregate=15&token={mint}` gives the 15-minute candles that find the trigger candle and count closes below the stop. `/pools/{pool}/trades/range` (up to 3 pages of 300, fetched only for the trigger candle) gives the first print at or below the stop, the gap in bps and the USD depth below the stop. Windows older than an hour are cached for 24h, so a replay usually costs 3–5 calls.
- **How does your project use Solana?** It reads the trigger print's transaction with Solana mainnet JSON-RPC `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 1`), checks that it succeeded and that the pool account is among its keys, and links the transaction, pool and mint to Solscan. Recorded demos skip RPC; live replays verify every trigger print.
- **Team members' X handles:** `[add X handle before submitting]`
- **Feedback on building with CoinGecko API:** `trades/range` with `next_cursor` makes historical replays possible on long-tail pools that have no centralized-exchange history. Per-trade `price_from_in_usd` / `price_to_in_usd` lets us read the token's own side without re-pricing. The page cap is the honest limit: when the trigger candle has more trades than three pages, we abstain instead of guessing. A documented maximum range per call would help plan paging.

## Demo script (2:55)

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:25 | Open `https://stoprehearsal.vercel.app/`. Hero card, then scroll to **How it works**. Point to `Powered by CoinGecko`. | "If you trade long-tail Solana tokens, your stop-loss is a guess. Would it have caught a brief wick? Held through a real breakdown? Or been skipped entirely by a gap? Stop-order Rehearsal replays a real past window of one pool's trades from CoinGecko against your stop, and tells you honestly what it would have met." |
| 0:25–1:05 | Click **Open app**. Under **Recorded demos**, click **FARTCOIN · wick**. Point at the amber stop line on the chart, the trigger candle, the trigger-print metrics and the verdict. | "Here is a recorded FARTCOIN session from November 20th, with a stop 10% under the open. At 4 AM UTC price dipped through it. The first sell at or below the stop printed at 4:07 for about $606, 51 basis points under the stop. But price closed below the stop only once and finished above it. Verdict: wick only. A stop here would have sold the bottom; holding was down 6.7% instead of 10.5%." |
| 1:05–1:40 | Click **Chadmas · gap through**. Point at the gap (415.75 bps), depth below stop, and the `closes below` count. | "Now Chadmas on December 8th. The first sell at or below this stop was a $654 print already 416 basis points below it. That is a gap through: a fill near the stop price was simply not on offer. The rule is fixed — 300 basis points or more is a gap — and it's checked before anything else." |
| 1:40–2:20 | Clear the demo. Paste a live mint (e.g. WIF), switch the stop to %, set the window, click **Replay this stop**. Show the verdict and the **Proof on Solana** line ("succeeded … the pool account is in the transaction"), then open the Solscan link. | "This works live on any Solana token CoinGecko tracks. Paste a mint, pick a stop and a window. The app pulls 15-minute candles, then fetches trades only for the trigger candle. The trigger print's transaction is read straight from Solana RPC: it succeeded and touched this pool. Here's the Solscan link. Every number is labelled observed or modelled; we never claim your order would have filled." |
| 2:20–2:40 | Click **Copy share link**, open it in a new tab, show the share page and its OG card preview. Scroll to the FAQ and the not-financial-advice note. | "Every replay has a share page with its own preview card. And when the data can't support a verdict — too few candles, or the trade feed is incomplete — the app abstains instead of guessing. It's not financial advice; it places no orders and holds no keys." |
| 2:40–2:55 | Show `README.md` (`npm install`, `npm test`, `npm run dev`), then the live URL. | "The math is pure and fixture-tested — 36 unit tests plus a link crawl — and both demos run with zero API keys. Rehearse your stop before the market does it for you, at stoprehearsal.vercel.app." |

Recording fallback: if the live replay is slow or rate-limited while recording, both recorded demos run with zero API calls, and `npm run build && npm start` runs the same app locally. [README](../README.md) · [Fixtures](../data/fixtures/)

## Judge questions

**Isn't this just a backtester?** No. A strategy backtester runs entry/exit rules over candles. Stop-order Rehearsal takes one stop level and asks what the tape actually offered at that price: the first real trade at or below it, how far under it was, and how much USD traded below it. It answers with a fixed, test-pinned rule, and it abstains when data is missing. [Replay math](../lib/replay.mjs) · [Tests](../lib/replay.test.mjs)

**How is it different from exit-slippage tools?** Exit-slippage and exit-ladder tools model today's depth for a size you might sell. Stop-order Rehearsal uses past prints from the pool's own trade history at the moment a stop would have triggered, and it keeps observed and modelled numbers apart. [Whitespace check](whitespace.md)

**Why Solana?** Long-tail Solana tokens trade on AMM pools with no order book and no exchange-side stop orders. Stops there are run by keepers or bots against on-chain prints, so the on-chain trade tape is the right thing to rehearse against, and every print is checkable with `getTransaction`. [Solana check](../lib/solana.mjs)

**What does CoinGecko give you beyond an RPC node?** Pool discovery by mint, USD-priced 15-minute OHLCV, and a paged, USD-priced historical trade feed per pool. Building that from raw RPC would mean decoding every swap of every AMM program. [Data layer](../lib/coingecko.mjs)

**Would anyone use it after the hackathon?** Spot holders of long-tail tokens and the bots that run stops for them need to know whether a level gets wicked or gapped. Repeated use is a hypothesis we're testing through the in-app feedback form, not proven demand.

## Submission checklist

- [x] Live site on `https://stoprehearsal.vercel.app/`: `/`, `/app`, `/r`, `/api/og`, 404, live non-demo replay with Solana proof, `375px` mobile.
- [ ] Set `RESEND_API_KEY`, `FEEDBACK_TO_EMAIL` and `RESEND_AUDIENCE_ID` on Vercel so feedback and sign-up go live (they show "opens soon" until then).
- [ ] Record the demo video (`<= 3 min`), upload public/unlisted, and add the link to `README.md` and this file.
- [ ] Before making the repository public (freeze `13 Dec 20:00 TR`): full git-history secret scan, then confirm with Selim.
- [ ] Fresh-clone check (`git clone` -> `npm install` -> `npm test` -> `npm run build` -> `npm start`) following `README.md`.
- [ ] Submit the Superteam Earn entry (by `15 Dec 22:00 TR`).
