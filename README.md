# Stop-order Rehearsal

**Look below your stop before the market does.** Pick a Solana token or pool, an entry, a stop and a past window. Stop-order Rehearsal (Stop Rehearsal for short on the site) replays that pool's real trades from the CoinGecko onchain API, finds the first sell at or below your stop, measures the gap, checks the trade on Solana, and gives a fixed-rule verdict: wick, gap through, clean stop-out, or not enough data.

Built for the Long Tail hackathon (CoinGecko × Superteam), track: **Trading & Financial Markets**. Built from Dec 10, 2026.

Website: [stoprehearsal.vercel.app](https://stoprehearsal.vercel.app) · **Powered by [CoinGecko API](https://www.coingecko.com/en/api)**

| Landing | App | Share page |
|---|---|---|
| [![Stop-order Rehearsal landing page](docs/images/landing.png)](https://stoprehearsal.vercel.app) | [![App replaying the FARTCOIN demo](docs/images/app.png)](https://stoprehearsal.vercel.app/app?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333) | [![Share page for the Chadmas gap-through replay](docs/images/share.png)](https://stoprehearsal.vercel.app/r?stop=0.000264058&entry=0.000269551&demo=chadmas-gap-2026-12-08) |
| "Look below your stop." | FARTCOIN: first sell 39.4 bps below the stop, wick only | Chadmas: first sell 415.8 bps below the stop, gap through |

**Why it matters:** a stop that "got hit" is often a wick, and a chart low says nothing about the first real sell. In a replay of a 10% stop over every rolling 24-hour window of 10 days on **18 Solana pools** (majors, xStocks and long-tail), the median pool touched the stop in **14.8%** of windows, and in a median **42.6%** of those touches, price closed the 24 hours back above the stop. Stop-order Rehearsal answers the next question for one pool and one window: what did the first sell at or below the stop actually look like? Details in [`research/sprint-3-ideas.md`](research/sprint-3-ideas.md#measured-results-and-build-scope) ([data](research/data/s3-stops.json), [script](research/scripts/s3-stops.py)).

## Try it

| | |
|---|---|
| **Website** | https://stoprehearsal.vercel.app |
| **App** | https://stoprehearsal.vercel.app/app: paste a token mint or pool, set an entry, a stop and a window, or open one of the two recorded examples |
| **FARTCOIN demo** | [/app?demo=fartcoin-2026-11-20](https://stoprehearsal.vercel.app/app?demo=fartcoin-2026-11-20&stop=0.07284&entry=0.0809333): a wick through a 10% stop |
| **Chadmas demo** | [/app?demo=chadmas-gap-2026-12-08](https://stoprehearsal.vercel.app/app?demo=chadmas-gap-2026-12-08&stop=0.000264058&entry=0.000269551): a gap through the stop |
| **Share page** | [/r?…](https://stoprehearsal.vercel.app/r?stop=0.000264058&entry=0.000269551&demo=chadmas-gap-2026-12-08): every replay gets a page with its own 1200×630 preview card |
| **How it works and FAQ** | https://stoprehearsal.vercel.app/#how · https://stoprehearsal.vercel.app/#faq |
| **Repo** | https://github.com/fylexcon/stop-order-rehearsal |

### How the demo works

1. Open the **FARTCOIN · wick** example. The window starts 2026-11-20 12:00 UTC on the Raydium Fartcoin/SOL pool, with the stop at **$0.07284**, 10% under the open.
2. The app finds the **trigger candle** (2026-11-21 04:00 UTC) and pulls its trades. Ordered by Solana slot, the **first sell** at or below the stop was **$299.74 at $0.0725532**, **39.38 bps** under the stop. 80 buys also printed down there; they show the touch but don't count as a stop-out.
3. Price closed below the stop only once and ended the window above it, so the verdict is **wick only**.
4. Switch to **Chadmas · gap through**. The first sell at or below the stop was **$654.05 at $0.00025308**, already **415.75 bps** under it. 300 bps or more is a **gap through**.
5. Read the two sections under the chart. **Observed** shows what the pool did (stop, first sell, gap, sell volume below the stop, closes below the stop). **Hypothetical** shows the return if sold at that first sell vs held to the window close (FARTCOIN: **-10.35%** vs **-6.67%**; Chadmas: **-6.11%** vs **-14.41%**).
6. The **Proof on Solana** panel reads the first sell's transaction with RPC `getTransaction`, confirms it succeeded and that the pool account is in it, and links it to **Solscan**.
7. **Copy share link** opens the same replay as a share page with its preview card.

## Building in public

- **Real data, not a mockup.** The two recorded demos hold **143** fifteen-minute candles and **3,426** individual trades from CoinGecko, each trade with its Solana slot ([`data/fixtures/`](data/fixtures)). The research run behind the idea read **19,129** fifteen-minute candles across 20 pools ([`research/data/`](research/data)).
- **Tested.** **66** unit tests cover the replay math, the verdict rules, the data layer, the API routes and the forms (`npm test`), plus a link crawl of the production build (`npm run test:links`).
- **Built in the open.** [32+ commits](https://github.com/fylexcon/stop-order-rehearsal/commits/main) and [3 merged pull requests](https://github.com/fylexcon/stop-order-rehearsal/pulls?q=is%3Apr+is%3Amerged) since Dec 10, with the research, the go/no-go tests and the build plan in [`research/`](research).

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
  LAND -- "feedback, sign-up" --> FORMS
  FORMS --> REDIS
  FORMS --> RESEND
  BUILD -- "candles, trades, slots" --> FIX
  BUILD --> OHLCV
  BUILD --> TRADES
```

- **Why only sells count:** a stop-loss sells. A buy at or below the stop shows that price touched it, but it isn't what a stop order would have met, so the app shows buys as a touch and never as a stop-out.
- **Why trades only for the trigger candle:** candles find the first 15-minute window that reached the stop, and only that candle's trades are fetched. That keeps a replay at **3–5 calls** while still showing the real first sell, its gap and the volume below the stop.
- **Why it abstains:** when the trade feed for the trigger candle is capped or incomplete, a candle has no valid price, there's no opening price, or several sells share the first slot and their unpublished order would change the verdict, the app says "abstain" instead of guessing.
- **Why read-only:** no wallet, no signing, no orders, no custody. A rehearsal is a check before a trade, and the API key stays on the server.

## CoinGecko API usage

CoinGecko is the whole data layer. Without it there is no replay.

| Endpoint | Use | Calls per replay |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Pick the highest-reserve pool where the mint is the base token, among the first page CoinGecko lists. Share links then pin that pool. | 1 (skipped when you paste a pool) |
| `GET /onchain/networks/solana/pools/{pool}` | Check a pasted pool and read its base mint | 1 (only with a pool) |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=15` | 15-minute USD candles for the window: find the trigger candle, count closes below the stop | 1 |
| `GET /onchain/networks/solana/pools/{pool}/trades/range` | Trades in the trigger candle only, up to 3 pages of 300: first sell at or below the stop (ordered by `block_number`), gap, sell volume below the stop | 1–3 |

**Call budget:** a live replay costs **3–5 calls**. Past windows are cached for 24 hours, so repeat views, share pages and preview cards are usually free, and the two recorded demos cost **0** calls. The server caps itself at **150 calls per 10 minutes** per instance (`COINGECKO_CALLS_PER_10MIN`), which is at most **648,000 calls a month** if it ran flat out, and each IP gets **20 live replays per 10 minutes**. Building the two demo fixtures used **174** calls (85 and 89, recorded in each fixture file).

## Repo map

| Folder | What |
|---|---|
| [`app/`](app) | Next.js App Router: landing page, `/app` replay workspace, `/r` share page, components and fonts |
| [`app/api/`](app/api) | Route handlers: `replay`, `og` (preview cards), `feedback`, `subscribe` |
| [`lib/`](lib) | Pure logic and its tests: replay math and verdicts, CoinGecko client, Solana check, rate limits, forms |
| [`data/fixtures/`](data/fixtures) | Recorded CoinGecko candles and trades for the FARTCOIN and Chadmas demos |
| [`scripts/`](scripts) | Build and refresh fixtures, backfill Solana slots, search a pool for a gap-through |
| [`tests/`](tests) | Link crawl of the production build |
| [`research/`](research) | Idea research, go/no-go tests, data, the build plan and the submission draft |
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
