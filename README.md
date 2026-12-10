# Stop Rehearsal

**Rehearse your stop-loss before the market does.** Pick a Solana token or pool, an entry, a stop and a past window. Stop Rehearsal replays that pool's real trades from the CoinGecko onchain API and shows what your stop would have met:
- the first real trade at or below it;
- how far below the stop that trade was;
- how much traded down there;
- whether price came back.

The trade is then checked on Solana mainnet.

Long Tail hackathon (CoinGecko API × Superteam), **Trading & Financial Markets** track. Built from scratch during the hackathon, starting 10 Dec 2026. Research and the build plan are in [`research/`](research/).

- Live app: **https://stoprehearsal.vercel.app**
- Demo video: _link added before submission_

![Landing page](docs/screenshots/landing.png)

## What you get

| | |
|---|---|
| **Verdict** | One of five fixed-rule verdicts: `no touch`, `wick only`, `gap through` (≥ 300 bps below the stop), `clean stop-out`, or `abstain` when the data can't support an answer. |
| **Observed metrics** | First trade ≤ stop, with its time, side and size. Gap below the stop in bps. USD volume and trade count at or below the stop. Candle closes below the stop. Return if stopped at that trade vs held to the window close. |
| **Proof on Solana** | The trigger trade's transaction, read with RPC `getTransaction`: it succeeded, and the pool account is in it. Linked to Solscan. |
| **Share pages** | `/r?…` renders the replay with a 1200×630 OG card, so a stop replay can be posted anywhere. |

Every number is **observed** from the named pool. The app never claims your order would have filled, and never predicts.

![App with the FARTCOIN demo replay](docs/screenshots/app.png)

## How CoinGecko API is used

CoinGecko is the core data source. Without it there is no replay.

| Endpoint | Used for | Calls per replay |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Pick the deepest pool where the mint is the base token (by `reserve_in_usd`) | 1 (skipped if you paste a pool) |
| `GET /onchain/networks/solana/pools/{pool}` | Verify a pasted pool and read its base mint | 1 (only with a pool) |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=15&token={mint}` | 15-minute USD candles for the window; finds the first candle that reached the stop | 1 |
| `GET /onchain/networks/solana/pools/{pool}/trades/range` | Individual trades, **only for the trigger candle**: first sell ≤ stop, gap, depth below the stop | 1–3 pages |

- **Budget:** a replay costs 3–5 calls. Past windows are cached for 24 h, so repeat views and share-card renders are free.
- **Abstaining:** if the trade feed hits its page cap, the app abstains instead of reporting a partial answer.
- **Rate limit:** live replays are limited per IP.
- **Key handling:** the API key only lives server-side (`lib/coingecko.mjs`, Route Handlers) and is never sent to the browser.

## How Solana is used

- **Onchain verification:** the trade that first reached the stop is fetched with Solana JSON-RPC `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 1`). The app checks that the transaction succeeded and that the pool account is among its account keys. The slot is shown and linked to Solscan.
- **Solana-native markets:** every replay runs on a Solana DEX pool (Raydium, Orca, Meteora, PumpSwap and others) through its pool address and token mint.
- **Read-only by design:** no wallet connection, no signing, no custody. A stop rehearsal is a pre-trade check.

## Run it locally

Requirements: Node 20+ (tested on Node 24).

```bash
git clone https://github.com/fylexcon/stop-order-rehearsal.git
cd stop-order-rehearsal
npm install
cp .env.example .env    # add COINGECKO_API_KEY for live replays (optional for the demo)
npm run dev             # http://localhost:3000
```

Without any keys, the landing page, the two recorded demos (FARTCOIN wick, Chadmas gap-through), the share pages and the OG cards all work. Live replays need `COINGECKO_API_KEY`. Feedback and sign-up need the Resend variables; until they are set, the forms show "opens soon".

### Tests

```bash
npm test               # unit tests: replay math, data layer (mocked), API routes, feedback/subscribe (mocked Resend)
npm run build
npm run test:links     # starts the production build and crawls every internal link
```

### Environment

See [`.env.example`](.env.example). Every variable is server-only except `NEXT_PUBLIC_SITE_URL`.

### Refresh the demo fixture

```bash
node --env-file=.env scripts/build-fixture.mjs fartcoin-2026-11-20 Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw 1795176000 24 3
```

## Honest limits

- One pool and one past window. Other pools or RFQ venues may have traded differently.
- A candle low set by one small trade does not prove your exchange or keeper would have triggered.
- CoinGecko's trade feed for a candle can be capped. When it is, the app abstains.
- Not financial advice.

## Stack

Next.js 16 (App Router) and TypeScript. The pure logic lives in `lib/*.mjs` and is tested with `node --test`. The chart is plain SVG. OG cards use `next/og`. Feedback and sign-up go through Resend.

![Share card](docs/screenshots/og-card.png)
