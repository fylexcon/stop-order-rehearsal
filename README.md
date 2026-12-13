# Stop-order Rehearsal

**Look below your stop before the market does.** Choose a Solana pool, a stop and a past window. Stop-order Rehearsal uses CoinGecko candles and trades to find the first sell at or below your stop, measure the gap and show where the window closed. The replay can report no touch, wick only, gap through or clean stop-out. It abstains when the evidence is inconclusive.

Built for the Long Tail hackathon (CoinGecko × Superteam), track: **Trading & Financial Markets**. Built from Dec 10, 2026.

Website: [stoprehearsal.vercel.app](https://stoprehearsal.vercel.app) · **Powered by [CoinGecko API](https://www.coingecko.com/en/api)**

**Server-rendered replays** · [FARTCOIN, wick only (39.4 bps)](https://stoprehearsal.vercel.app/r?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333) · [Chadmas, gap through (415.8 bps)](https://stoprehearsal.vercel.app/r?demo=chadmas-gap-2026-12-08&stop=0.000264058&entry=0.000269551)

| Landing | App | Share page |
|---|---|---|
| [![Stop-order Rehearsal landing page](docs/images/landing.png)](https://stoprehearsal.vercel.app) | [![App replaying the FARTCOIN demo](docs/images/app.png)](https://stoprehearsal.vercel.app/app?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333) | [![Share page for the Chadmas gap-through replay](docs/images/share.png)](https://stoprehearsal.vercel.app/r?stop=0.000264058&entry=0.000269551&demo=chadmas-gap-2026-12-08) |
| "Rehearse your stop." | FARTCOIN: first sell 39.4 bps below the stop, wick only | Chadmas: first sell 415.8 bps below the stop, gap through |

<p align="center"><a href="https://stoprehearsal.vercel.app"><img src="docs/images/landing-phone.png" alt="Stop-order Rehearsal landing page at phone width" width="300"></a><br><sub>Landing page at phone width</sub></p>

**Why it matters.** A chart low can show a touch without telling you where the first sell happened. We tested a 10% stop over 10 days of overlapping 24-hour windows on **18 Solana pools**. The median touch rate was **14.77%**. Among the 14 pools with a touch, the median share of touched windows that closed back above the stop was **42.55%**. These candle counts include recoveries after prolonged dips as well as brief wicks. Download the per-pool CSV from the replay workspace. Details in [`research/sprint-3-ideas.md`](research/sprint-3-ideas.md#measured-results-and-build-scope) ([data](research/data/s3-stops.json), [corrected WIF](research/data/s3-stops-wif.json), [script](research/scripts/s3-stops.py)).

## Try it

| | |
|---|---|
| **Website** | https://stoprehearsal.vercel.app |
| **App** | [Try your own stop](https://stoprehearsal.vercel.app/app) with a mint or pool. The default is 10% below your entry over the latest completed 24 hours. Leave entry blank to use the window open. |
| **FARTCOIN demo** | [/app?demo=fartcoin-2026-11-20](https://stoprehearsal.vercel.app/app?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333): a wick through a 10% stop |
| **Chadmas demo** | [/app?demo=chadmas-gap-2026-12-08](https://stoprehearsal.vercel.app/app?demo=chadmas-gap-2026-12-08&stop=0.000264058&entry=0.000269551): a gap through the stop |
| **Your wallet** | [/wallet](https://stoprehearsal.vercel.app/wallet): paste a Solana address or use Phantom's public key. Balances come from Solana RPC (SOL, SPL and Token-2022), prices from CoinGecko, and each priced token gets a one-click 5%, 10% or 20% stop replay |
| **Stop ladder** | Under every replay: the same window at 2%, 5%, 10%, 15%, 20% and 30% stops, with when each was first touched, how many closes stayed at or below it, and a Replay button for each rung |
| **Study** | [/study](https://stoprehearsal.vercel.app/study): the 10% headline plus the same 18 pools counted at six stop distances, from 29.6% of windows touched at 5% to 0.6% at 30% |
| **How it works and FAQ** | https://stoprehearsal.vercel.app/#how · https://stoprehearsal.vercel.app/#faq |
| **Repo** | https://github.com/fylexcon/stop-order-rehearsal |

### How the demo works

1. Open the **FARTCOIN · wick** example. The window starts 2026-11-20 12:00 UTC on the Raydium Fartcoin/SOL pool, with the stop at **$0.07284**, 10% under the open.
2. The app finds the **trigger candle** (2026-11-21 04:00 UTC) and pulls its trades. Ordered by time and Solana slot, the **first sell** at or below the stop was **$299.74 at $0.0725532**, **39.38 bps** under the stop. Buys at or below the stop also show a touch. Only sells count toward a stop-out.
3. Price closed at or below the stop only once and ended the window above it, so the verdict is **wick only**.
4. Switch to **Chadmas · gap through**. The first sell at or below the stop was **$654.05 at $0.00025308**, already **415.75 bps** under it. 300 bps or more is a **gap through**.
5. Read the two sections under the chart. **Observed** shows what the pool did (stop, first sell, gap, sell volume below the stop, closes at or below the stop). **Hypothetical** shows the return if sold at that first sell vs held to the window close (FARTCOIN: **-10.35%** vs **-6.67%**; Chadmas: **-6.11%** vs **-14.41%**).
6. Check the pool, mint and transaction on Solscan. The **Solana RPC result** panel shows the checks for the first sell.
7. **Copy share link** copies the replay URL. **Open share page** shows the server-rendered result.

## Building in public

The [recorded demos](data/fixtures/) contain CoinGecko candles and individual trades with Solana slots. The [research](research/), [commits](https://github.com/fylexcon/stop-order-rehearsal/commits/main) and [pull requests](https://github.com/fylexcon/stop-order-rehearsal/pulls) document how the replay rules were developed. Run `npm test` for the unit tests. After `npm run build`, run `npm run test:links` for production tests covering links, rendered results, API responses and forms.

## Architecture

```mermaid
flowchart TB
  subgraph Browser
    LAND["Landing page /"]
    APP["Replay app /app"]
    SHARE["Share page /r"]
  end

  subgraph Vercel["Vercel (Next.js 16)"]
    ROUTE["Route /api/replay"]
    OG["Route /api/og<br/>1200x630 preview card"]
    API["Replay engine<br/>verdict rules, per-IP limit"]
    FORMS["Routes /api/feedback · /api/subscribe"]
    CACHE[("In-memory cache<br/>and rate limits")]
    FIX[("Recorded fixtures<br/>FARTCOIN · Chadmas")]
  end

  subgraph Data["Data sources (CoinGecko onchain API)"]
    POOLS["tokens/:mint/pools"]
    POOL["pools/:pool"]
    OHLCV["pools/:pool/ohlcv/minute"]
    TRADES["pools/:pool/trades/range"]
  end

  subgraph Solana["Solana mainnet"]
    RPC["JSON-RPC getTransaction"]
    JUP["Jupiter token metadata and quote"]
    SCAN["Solscan link"]
  end

  subgraph Jobs["Offline scripts"]
    BUILD["build-fixture · add-slots · find-gap"]
  end

  RESEND["Resend<br/>feedback and sign-ups"]
  REDIS[("Upstash Redis<br/>form limits")]

  LAND --> APP
  APP -- "mint, pool, entry, stop, window" --> ROUTE --> API
  SHARE -- "server render" --> API
  SHARE -- "preview card" --> OG --> API
  API --> CACHE
  API -- "demo replays" --> FIX
  CACHE --> POOLS
  CACHE --> POOL
  CACHE --> OHLCV
  CACHE -- "trigger candle only" --> TRADES
  API -- "first sell's transaction" --> RPC
  APP --> SCAN
  APP --> QUOTE["Route /api/quote"] --> JUP
  SHARE --> SCAN
  LAND -- "feedback, sign-up" --> FORMS
  FORMS --> REDIS
  FORMS --> RESEND
  BUILD -- "candles, trades, slots" --> FIX
  BUILD --> OHLCV
  BUILD --> TRADES
```

- **Why only sells count:** a stop-loss sells. A buy at or below the stop shows that price touched it, but it isn't what a stop order would have met, so the app shows buys as a touch and never as a stop-out.
- **Why trades only for the trigger candle:** candles find the first 15-minute window that reached the stop, and only that candle's trades are fetched. That keeps a replay to **at most five CoinGecko calls** while still showing the real first sell, its gap and the volume below the stop.
- **Why it abstains:** when the trade feed for the trigger candle is capped or incomplete, a candle has no valid price, there's no opening price, or several sells share the first slot and their unpublished order would change the verdict, the app says "abstain" instead of guessing.
- **Why read-only:** no signing, no orders, no custody. The wallet page reads a public address only. A rehearsal is a check before a trade, and the API key stays on the server.

## How Solana is used

- After a replay, the app fetches a separate **read-only Jupiter quote**. Enter a USD value at the stop (default $100) and choose USDC or SOL. The server looks up the exact mint’s decimals with Jupiter Tokens V2, divides that value by the stop price and rounds down to whole token units at the mint’s precision. It sends that amount to [Jupiter Swap V2](https://developers.jup.ag/docs/swap/order-and-execute) via `GET /swap/v2/order` without a taker or API key. No transaction is requested, signed or submitted.
- The quoted price is Jupiter’s USD value of the output divided by tokens sold. Its distance from the historical stop includes market moves since the replay. Jupiter’s price impact is shown separately. Routes may span other pools and the estimate excludes network costs. Quotes show the UTC retrieval time and are cached for 30 seconds per instance. A missing route or timeout leaves the historical result intact.

- The replay orders pool trades by timestamp, then by Solana slot (CoinGecko’s `block_number`) within each second. Sells tied in a slot or missing reliable ordering are shown as a range. If their order could change the verdict, the replay abstains.
- For a single first sell at or below the stop, the server reads its signature with Solana mainnet `getTransaction`. The card says “Transaction and pool checked on Solana” only if the transaction succeeded, its account keys include the pool and the RPC slot matches the trade’s slot. CoinGecko supplies the trade side, USD price and size.
- The app and share pages link the pool account, token mint and available transaction to Solscan. The replay is read-only. The optional wallet page reads only a public address (pasted, or the public key Phantom shares on connect) and never asks to sign. There is no order placement.

## How CoinGecko API is used

CoinGecko supplies pool discovery, candle prices and individual trades. Both recorded examples use snapshots of these responses.

| Endpoint | Use | Calls per replay |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Pick the highest-reserve pool where the mint is the base token, among the first page CoinGecko lists. Share links then pin that pool. | 1 (skipped when you paste a pool) |
| `GET /onchain/networks/solana/pools/{pool}` | Check a pasted pool and read its base mint | 1 (only with a pool) |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=15` | 15-minute USD candles for the window: find the trigger candle, count closes at or below the stop | 1 |
| `GET /onchain/networks/solana/pools/{pool}/trades/range` | Trades in the trigger candle only, up to 3 pages of 300: first sell at or below the stop (ordered by `block_number`), gap, sell volume below the stop | 0 if untouched, otherwise 1–3 |

An uncached live replay uses two calls for pool discovery and candles, plus up to three trade pages if the stop was touched. Candle and trade responses are cached for 24 hours when the requested period ended over an hour ago, and for one minute otherwise. Recorded examples need no CoinGecko calls. The [upstream budget](lib/coingecko.mjs) and [per-IP replay limit](lib/api-replay.mjs) protect the live API.

## Repo map

| Folder | What |
|---|---|
| [`app/`](app) | Next.js App Router: landing page, `/app` replay workspace, `/r` share page, components and fonts |
| [`app/api/`](app/api) | Route handlers: `replay`, `quote`, `og` (preview cards), `feedback`, `subscribe` |
| [`lib/`](lib) | Pure logic and its tests: replay math and verdicts, CoinGecko client, Solana check, rate limits, forms |
| [`data/fixtures/`](data/fixtures) | Recorded CoinGecko candles and trades for the FARTCOIN and Chadmas demos |
| [`scripts/`](scripts) | Build and refresh fixtures, backfill Solana slots, search a pool for a gap-through |
| [`tests/`](tests) | Link crawl of the production build |
| [`research/`](research) | Idea research, go/no-go tests, data, the build plan and the submission overview |
| [`docs/images/`](docs/images) | README screenshots from the live site |

## Run it locally

Requirements: Node 20+.

```bash
git clone https://github.com/fylexcon/stop-order-rehearsal.git
cd stop-order-rehearsal
npm ci
cp .env.example .env.local   # add COINGECKO_API_KEY for live replays (the demos work without it)
npm test
npm run build
npm run dev                  # http://localhost:3000
```

Without any keys, the landing page, both recorded demos, the share pages and the preview cards all work. Live replays need `COINGECKO_API_KEY`. Feedback and sign-up need the Resend variables and show "opens soon" until they're set. Every variable is server-only except `NEXT_PUBLIC_SITE_URL`; see [`.env.example`](.env.example). After `npm run build`, `npm run test:links` crawls every internal link.

To refresh a demo fixture: `node --env-file=.env.local scripts/build-fixture.mjs fartcoin-2026-11-20 Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw 1795176000 24 3`

## Limits

- **Observed vs Hypothetical.** Observed numbers are another trader's real trades on one pool. The returns are arithmetic on those prices, not a fill. Your exchange, wallet or keeper may have triggered at a different time, on a different venue, or not at all.
- **One pool, one past window.** Other pools and RFQ venues may have traded differently, and a past window doesn't predict the next one.
- **Data gaps.** CoinGecko's trade feed for a candle can hit the 3-page cap, and a candle can be missing a valid price. When that happens the app abstains.
- **Same-slot order.** Trade order inside one Solana slot isn't published. Tied sells are shown as a range, and the app abstains when their order would change the verdict.
- **Single RPC.** The proof uses one Solana RPC endpoint (the public mainnet one by default). If it fails, the panel says the check is unavailable and the replay still shows.
- **Per-instance limits.** The replay cache and rate limits live in memory on each server instance. Only the forms share limits through Upstash.
- **Not financial advice.** It places no orders and holds no keys.

## Built with

- **[CoinGecko API](https://www.coingecko.com/en/api)**: onchain pools, 15-minute OHLCV and the paged historical trade feed for every Solana pool the app replays ([`lib/coingecko.mjs`](lib/coingecko.mjs)).
- **[Solana](https://solana.com)**: JSON-RPC `getTransaction` checks that the first sell succeeded and touched the pool, linked to [Solscan](https://solscan.io) ([`lib/solana.mjs`](lib/solana.mjs)).
- **[Next.js](https://nextjs.org)**: App Router pages, Route Handlers and `next/og` preview cards.
- **[Vercel](https://vercel.com)**: hosting for the site and the API routes.
- **[Upstash](https://upstash.com)**: Redis for shared rate limits on the feedback and sign-up forms ([`lib/form-limit.mjs`](lib/form-limit.mjs)).
- **[Resend](https://resend.com)**: feedback email and sign-ups that ask for confirmation before any email ([`lib/feedback.mjs`](lib/feedback.mjs)).

## Team

- **Selim** ([@fylexcon](https://github.com/fylexcon)): research, replay engine, app and site

## License

MIT. See [LICENSE](LICENSE).
