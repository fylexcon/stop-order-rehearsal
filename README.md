# Stop Rehearsal

**Rehearse your stop-loss before the market does.** Pick a Solana token or pool, an entry, a stop and a past window. Stop Rehearsal replays that pool's real trades from the CoinGecko onchain API and shows what your stop would have met:
- the first real trade at or below it;
- how far below the stop that trade was;
- how much traded down there;
- whether price came back.

When the first sell is identifiable, the app checks its transaction on Solana mainnet and shows the result.

Long Tail hackathon (CoinGecko API × Superteam), **Trading & Financial Markets** track. Built from scratch during the hackathon, starting 10 Dec 2026. Research and the build plan are in [`research/`](research/).

- Live app: **https://stoprehearsal.vercel.app**
- Demo video: _link added before submission_

![Landing page](docs/screenshots/landing.png)

## What you get

| | |
|---|---|
| **Verdict** | One of five fixed-rule verdicts: `no touch`, `wick only`, `gap through` (first sell or candle open ≥ 300 bps below the stop, compared before rounding), `clean stop-out`, or `abstain` when the data can't support an answer. |
| **Observed metrics** | First **sell** ≤ stop (buys only count as touches), ordered by second and then Solana slot, with its time, slot and size. Gap below the stop in bps. Sell volume and count at or below the stop from that slot to the end of the candle. Candle closes below the stop. |
| **Hypothetical returns** | Return if sold at that first sell vs held to the window close: arithmetic on observed prices, not a fill. |
| **Proof on Solana** | The first sell's transaction, read with RPC `getTransaction`: it succeeded, and the pool account is in it. Linked to Solscan. |
| **Share pages** | `/r?…` renders the replay with a 1200×630 OG card, so a stop replay can be posted anywhere. |

Every number is labelled **observed** (from the named pool) or **hypothetical** (the two returns). The app never claims your order would have filled, and never predicts.

**Order uncertainty.** CoinGecko can supply a trade's slot (`block_number`). Sells in the same slot remain unordered, and a missing slot leaves the deciding second unordered. The app shows the price and hypothetical return ranges for multiple possible first sells. If their order changes the verdict, it abstains (`print_order_ambiguous`).

![App with the FARTCOIN demo replay](docs/screenshots/app.png)

## How CoinGecko API is used

CoinGecko is the core data source. Without it there is no replay.

| Endpoint | Used for | Calls per replay |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Pick the highest-`reserve_in_usd` pool where the mint is the base token, among the first page CoinGecko lists (not a market-wide search). Share links pin the chosen pool. | 1 (skipped if you paste a pool) |
| `GET /onchain/networks/solana/pools/{pool}` | Verify a pasted pool and read its base mint | 1 (only with a pool) |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=15&token={mint}` | 15-minute USD candles for the window; finds the first candle that reached the stop | 1 |
| `GET /onchain/networks/solana/pools/{pool}/trades/range` | Individual trades, **only for the trigger candle**: first sell ≤ stop, gap, depth below the stop | 1–3 pages |

- **Budget:** a replay costs 3–5 calls. Past windows are cached for 24 h (bounded in-memory cache), so repeat views and share-card renders are usually free.
- **Abstaining:** the app abstains if a candle is missing a valid OHLC price or the trade feed is capped, unconfirmed or missing a valid price. An unreadable upstream response returns a clear error.
- **Rate limits:** one per-IP limit covers every live entry point (`/api/replay`, `/r` share pages, `/api/og` cards), and one upstream budget per server instance caps CoinGecko calls (`COINGECKO_CALLS_PER_10MIN`, default 150).
- **Window and basis:** the start rounds **up** to the next 15-minute candle. Without an entry price, the entry (and a % stop) is the open of the candle at that start; if CoinGecko has no candle there, the app abstains (`opening_price_unavailable`) rather than using a later open.
- **Key handling:** the API key only lives server-side (`lib/coingecko.mjs`, Route Handlers) and is never sent to the browser.

## How Solana is used

- **Onchain verification:** when the first sell is identifiable, the app looks it up with Solana JSON-RPC `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 1`) and checks the transaction status and pool account. The app shows the outcome and links the transaction to Solscan.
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

The forms use Upstash Redis for shared rate limits when a complete Upstash or Vercel KV REST credential pair is present. The feedback cap defaults to 50 send attempts per UTC day. With neither pair configured, limits apply per server instance. Sign-ups are saved in Resend as unsubscribed pending confirmation.

### Refresh the demo fixture

```bash
node --env-file=.env scripts/build-fixture.mjs fartcoin-2026-11-20 Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw 1795176000 24 3
```

## Honest limits

- One pool and one past window. Other pools or RFQ venues may have traded differently.
- A candle low set by one small trade does not prove your exchange or keeper would have triggered.
- CoinGecko's trade feed for a candle can be capped. When it is, the app abstains.
- Trade order inside one Solana slot isn't published. Ties are shown as a range, or the app abstains when they change the verdict.
- Not financial advice.

## Stack

Next.js 16 (App Router) and TypeScript. The pure logic lives in `lib/*.mjs` and is tested with `node --test`. The chart is plain SVG. OG cards use `next/og`. Feedback and sign-up go through Resend.

![Share card](docs/screenshots/og-card.png)
