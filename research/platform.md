# Long Tail: Trading & Financial Markets — Platform & Technical Stack Research

> Verified against official documentation and primary technical sources on 2026-12-10 (UTC+3). Claims or precedents not directly verified from live primary sources are explicitly tagged `[Not verified]`.

---

## 1. Official CoinGecko API Endpoints (REST & WebSocket)

- **Pro / Analyst REST Base URL:** `https://pro-api.coingecko.com/api/v3`
- **Auth Header:** `x-cg-pro-api-key: <YOUR_KEY>` (never expose in client-side bundles; proxy via backend).
- **Demo REST Base URL (public/free tier only):** `https://api.coingecko.com/api/v3` (`x-cg-demo-api-key`).
- **Docs Index for Agents:** `https://docs.coingecko.com/llms.txt`

### Core Market & Derivatives Endpoints
| Domain | Endpoint | Key Uses for Trading & Risk |
|---|---|---|
| Spot & Multi-Asset | `GET /simple/price`, `GET /simple/token_price/{id}` | Low-latency reference prices, 24h vol/change, last updated timestamp |
| Markets & Screening | `GET /coins/markets` | Ranked markets with FDV, mcap, volume, ATH/ATL, sparklines, category filter (e.g., tokenized stocks/RWAs) |
| Order-Book Depth & Spreads | `GET /coins/{id}/tickers?depth=true` | Venue-level `bid_ask_spread_percentage`, `cost_to_move_up_usd`, `cost_to_move_down_usd` (±2% depth), `trust_score`, `is_anomaly`, `is_stale` |
| Historical Charts | `GET /coins/{id}/market_chart`, `/market_chart/range`, `/ohlc` | Reference spot history & benchmark returns |
| Derivatives & Perps | `GET /derivatives`, `GET /derivatives/exchanges`, `GET /derivatives/exchanges/{id}` | Perp funding rates, open interest, basis (`spread` vs index), volume across venues |
| Derivatives Underlyings *(Analyst+)* | `GET /derivatives/underlyings`, `GET /derivatives/underlyings/list` | Underlying-grouped perp prices, OI, funding rates, and volume |
| Global & Treasuries | `GET /global`, `GET /global/decentralized_finance_defi`, `GET /companies/public_treasury/{coin_id}` | Macro dominance, DeFi TVL ratios, institutional BTC/ETH treasury benchmarks |

### Onchain DEX API (GeckoTerminal-Backed, Under `/onchain`)
Use `network = solana` for Solana pools and tokens:
| Domain | Endpoint | Key Uses |
|---|---|---|
| Networks & DEXes | `GET /onchain/networks`, `GET /onchain/networks/solana/dexes` | Canonical network/DEX IDs (Raydium, Orca, Meteora, PumpSwap, etc.) |
| Pool Discovery & Megafilter *(Analyst+)* | `GET /onchain/pools/megafilter` | Cross-DEX filtering by volume, liquidity, age, txns, security checks, and quote/asset presets (including `rwa_stock`) |
| Pools & Batching | `GET /onchain/networks/solana/pools`, `/pools/{pool_address}`, `/pools/multi/{addresses}` | Pool reserves, FDV, price changes, buy/sell counts across 5m/1h/6h/24h |
| Pool & Token OHLCV | `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}`, `/tokens/{token_address}/ohlcv/{timeframe}` | `minute`, `hour`, `day` candles; preserves dead/inactive pool history for survivorship-bias-free backtests |
| Trades & Range | `GET /onchain/networks/solana/pools/{pool_address}/trades`, `/trades/range`, `/tokens/{token_address}/trades` | Real swap fills, trade sizes, timestamps, maker addresses for execution-quality & slippage audits |
| Token Metadata & Security | `GET /onchain/networks/solana/tokens/{address}`, `/tokens/multi/{addresses}`, `/tokens/{address}/info` | `gt_score`, `gt_score_details`, `gt_verified`, `launchpad_details`, GoPlus/De.Fi security flags |
| Holders & Top Traders *(Analyst+)* | `GET /onchain/networks/solana/tokens/{address}/top_holders`, `/holders_chart`, `/top_traders` | Holder concentration risk, historical holder growth/bleed, whale/smart-money PnL & volume (up to 50 traders) |

### WebSocket API (Analyst+ Included)
All 6 CoinGecko WebSocket channels are unlocked on Analyst:
1. `CGSimplePrice` (`C1`) — real-time aggregated coin prices
2. `OnchainSimpleTokenPrice` (`G1`) — real-time DEX token prices
3. `OnchainTrade` (`G2`) — live pool swap stream
4. `OnchainOHLCV` (`G3`) — live candle updates
5. `OnchainNewToken` (`G4`) — real-time new token creations & launchpad graduations (**Analyst+**)
6. `OnchainPoolStats` (`G5`) — real-time rolling buy/sell pool statistics

---

## 2. Ten Less-Used CoinGecko Data Points (High Signal for Trading & Risk)

| # | Data Point / Endpoint | Why It Matters for Trading & Risk | Hackathon / Public Precedent |
|---|---|---|---|
| 1 | **`cost_to_move_up_usd` & `cost_to_move_down_usd`** (`GET /coins/{id}/tickers?depth=true`) | Measures exact ±2% order-book depth asymmetry on CEX venues—exposes thin-book manipulation and directional liquidation risk far better than 24h volume. | `[Not verified]` — rarely surfaced in retail hackathon dashboards; standard in institutional liquidity reports. |
| 2 | **`is_anomaly` & `is_stale` + `bid_ask_spread_percentage`** (`GET /coins/{id}/tickers`) | Built-in outlier and stale-feed flags per venue; essential for preventing bad reference prices in RWA/xStocks premium trackers and execution audits. | `[Not verified]` — commonly ignored in basic price wrappers, causing false arb alerts. |
| 3 | **`GET /onchain/pools/megafilter` with `rwa_stock` preset & security filters** | Single-call server-side screening across Solana DEX pools by liquidity, age, tx count, `no_honeypot`, and tokenized stock presets—replaces brittle multi-call client filtering. | `[Not verified]` — newer Analyst+ endpoint; underused compared to `/coins/markets`. |
| 4 | **Dead / Inactive Pool OHLCV History** (`/onchain/networks/solana/pools/{pool}/ohlcv/{tf}`) | Enables survivorship-bias-free strategy backtesting and LP impermanent-loss simulation across pools that rugged or migrated. | Directly highlighted as a prompt in the Long Tail Trading track listing; prior winning hackathon implementation `[Not verified]`. |
| 5 | **Time-Range Pool Trades** (`/onchain/networks/solana/pools/{pool}/trades/range`) | Allows exact fill-time comparison of a wallet's on-chain swap against contemporaneous pool trades to compute hidden slippage and adverse selection. | `[Not verified]` — most apps only pull `/trades` (latest 300) rather than historical range audits. |
| 6 | **Historical Holder Count Series** (`/onchain/networks/solana/tokens/{addr}/holders_chart`) | Tracks holder expansion vs. distribution/bleed over time—strong leading risk signal for LP pool selection and rug-pull decay detection. | `[Not verified]` — Analyst+ exclusive; seldom combined with LP fee/IL models. |
| 7 | **Top Token Holders Concentration** (`/onchain/networks/solana/tokens/{addr}/top_holders`) | Quantifies top-10 / top-20 whale concentration and unlocked supply overhang right next to position-sizing or LP entry calculators. | Standard in Solana rug-checkers (e.g., RugCheck); direct CoinGecko-API-driven hackathon precedent `[Not verified]`. |
| 8 | **Top Token Traders (up to 50)** (`/onchain/networks/solana/tokens/{addr}/top_traders`) | Identifies smart-money vs. wash-trading concentration in a pool before an LP commits capital or a trader follows momentum. | `[Not verified]` — Analyst+ exclusive endpoint. |
| 9 | **Derivatives Underlyings Aggregation** (`GET /derivatives/underlyings`) | Maps funding rates, open interest, and perp volume grouped by underlying asset in one call—ideal for cross-venue basis/carry monitors. | `[Not verified]` — most hackathon builders scrape `/derivatives` raw tickers instead. |
| 10 | **`launchpad_details` + `OnchainNewToken` (`G4`) + `gt_score_details`** | Tracks Pump.fun / launchpad graduation percentage, migrated pool address, and granular GeckoTerminal risk sub-scores in real time. | `[Not verified]` — `G4` requires Analyst+, making it unavailable to free-tier builders. |

*(Note: `GET /coins/{id}/circulating_supply_chart` is **Enterprise-only** and NOT available on the hackathon Analyst key—do not design around it.)*

---

## 3. CoinGecko Analyst Plan Limits (Hackathon Complimentary Key)

Verified from CoinGecko Pro API documentation and the Long Tail track listing:
- **Monthly Call Quota:** **500,000 credits/month** (hackathon complimentary key valid through `2026-12-31`; claim by `2026-12-12T23:59:00Z`).
- **REST Rate Limit:** **500 requests per minute (RPM)** per API key/IP.
- **WebSocket Limits:**
  - Up to **10 concurrent socket connections**.
  - Up to **100 token/pool subscriptions** per channel, per socket.
  - Access to **all 6 channels** (`C1`, `G1`–`G5`).
  - **Credit burn:** **0.1 credit per WebSocket response returned** (high-frequency `G2` trade streams on active SOL pools can burn credits fast if left subscribed globally—subscribe on demand or aggregate server-side!).
- **Webhooks:** **Not included by default** on the complimentary Analyst key (must email `support@coingecko.com` with subject `[Hackathon] Webhook access` to request).
- **Plan Exclusions to Watch:** Enterprise-only endpoints (e.g., `/coins/{id}/circulating_supply_chart`, `/circulating_supply_chart/range`) will return 403/plan-restricted errors on Analyst.
- **Caching Discipline:** CoinGecko caches many REST endpoints (30s–5m depending on endpoint). Add a server-side TTL cache (e.g., 15–60s) so judge demo traffic and page refreshes never hit 429s or waste credits.

---

## 4. CoinGecko MCP Server & Agent Skill

### Official CoinGecko MCP Servers
1. **CoinGecko Docs MCP (Documentation Lookup):**
   - Remote HTTP endpoint: `https://docs.coingecko.com/mcp`
   - Lets coding agents verify exact parameters, response schemas, and WebSocket formats live.
2. **CoinGecko API MCP (Live Market Data):**
   - **Remote keyless (shared rate limits):** `https://mcp.api.coingecko.com/mcp` (Streamable HTTP).
   - **Local keyed (Analyst/Pro key):** `npx -y @coingecko/coingecko-mcp` with `COINGECKO_PRO_API_KEY` and `COINGECKO_ENVIRONMENT=pro`.

### Official CoinGecko Agent Skill (`coingecko/skills`)
- Installable via `npx skills add coingecko/skills -g -y` (or cloned from `github.com/coingecko/skills`).
- Enforces live API lookups instead of hallucinated prices/endpoints and embeds CoinGecko + GeckoTerminal endpoint recipes.
- **Usage note for this hackathon:** Useful for dev-time accuracy and for AI-assisted workflows, but remember the Long Tail Trading track requires the **product itself** to run CoinGecko API calls cleanly end-to-end (and if the main product is an autonomous agent, it belongs in the AI Agents track, not Trading).

---

## 5. Jupiter APIs (Swap V2, Ultra V1, Recurring V1)

Verified from `dev.jup.ag`:
- **Authentication:** Free universal API key from `https://portal.jup.ag` passed via `x-api-key: <KEY>`. Keyless endpoints are heavily throttled (e.g., Price API V3 keyless = 0.5 RPS).
- **Ultra Swap API (`https://api.jup.ag/ultra/v1/`) — Best Default for Hackathon Execution:**
  - Eliminates manual RPC tuning, priority-fee estimation, and compute-budget config; Jupiter handles routing and transaction landing.
  - `GET /ultra/v1/order` — returns quote + base64 unsigned transaction + `requestId`.
  - `POST /ultra/v1/execute` — submits signed transaction + `requestId`.
  - `GET /ultra/v1/holdings/{walletAddress}` — wallet token balances without burning your Solana RPC quota.
  - `GET /ultra/v1/shield` — token security warnings (freeze authority, mint authority, etc.) to pair with CoinGecko `gt_score`.
  - **Dynamic Rate Limit:** Base **50 req / 10s** (with free API key), scaling automatically with 24h executed volume.
- **Swap API V2 (`https://api.jup.ag/swap/v2/`):**
  - `GET /swap/v2/order` + `POST /swap/v2/execute` (meta-aggregator managed landing) or `GET /swap/v2/build` for raw instructions when composing custom CPI/multi-instruction transactions (e.g., atomic Pyth update + swap).
- **Recurring API (`https://api.jup.ag/recurring/v1/`):**
  - `POST /recurring/v1/createOrder` (time-based DCA order returning unsigned tx) and `GET /recurring/v1/getRecurringOrders` (active/historical orders by wallet).
  - *Note:* Jupiter docs indicate Recurring V1 is being superseded by newer DCA/Trigger frameworks; verify exact active route status before depending on it for a live demo.
- **Rate-Limit Headers:** Respect `x-ratelimit-remaining` and `x-ratelimit-reset` (Unix seconds) with exponential backoff on `429`.

---

## 6. Solana RPC Options & Limits

| Provider / Endpoint | Free Tier Quota | Rate Limits | Notes for Hackathon |
|---|---|---|---|
| **Public Mainnet-Beta** (`https://api.mainnet-beta.solana.com`) | Keyless | ~100 req / 10s per IP; ~4 RPS per single method; 40 concurrent conns | **Do NOT use for live demos.** Explicitly non-production; frequent 429s and dropped `sendTransaction` calls. |
| **Helius Free Tier** | 1,000,000 credits/month | 10 RPS standard RPC; 2 RPS DAS/Enhanced APIs; 1 RPS `sendTransaction`; 5 WebSockets | Best free hackathon default. Standard RPC = 1 credit; `getProgramAccounts`, `getTransactionsForAddress`, DAS/Enhanced APIs = 10 credits. |
| **QuickNode / Triton** | Free/starter tiers vary `[Not verified]` | Provider-dependent | Good backup RPCs; configure RPC URL via `.env` so judges can plug in their own. |

- **Best Practice:** Keep RPC URLs server-side (or configurable via `.env.example`), offload token balances to Jupiter `/ultra/v1/holdings/{wallet}` where possible, and use Helius Enhanced Transactions / `getTransactionsForAddress` for wallet swap-history parsing (execution-quality reports).

---

## 7. Sign-In With Solana (SIWS)

- **Spec:** Built into Solana Wallet Standard (`solana:signIn` feature; pioneered by Phantom & Solana Labs, analogous to EIP-4361). Replaces legacy two-step `connect` + `signMessage` flows.
- **Client Flow:** Request a server-generated `nonce`, pass `SolanaSignInInput` (`domain`, `uri`, `statement`, `nonce`, `issuedAt`, optional `expirationTime`, `chainId`) to `wallet.features['solana:signIn'].signIn(input)`. The wallet formats and signs the human-readable message.
- **Server Verification:** Use `verifySignIn(input, output)` from `@solana/wallet-standard-util` (converting `publicKey`, `signature`, `signedMessage` to `Uint8Array`).
- **Mandatory Backend Checks:** `verifySignIn` validates cryptography and message format, **not** replay state. Your backend must independently verify:
  1. `nonce` was issued by your server, is single-use, and not expired.
  2. `domain` matches your deployment host.
  3. `expirationTime` (if set) has not passed.
- **Fallback:** Some wallets do not yet implement `solana:signIn`; gracefully fall back to `connect()` + `signMessage()` or read-only wallet address input so judges without a specific wallet can still test every feature.

---

## 8. Solana Actions & Blinks

- **Discovery (`actions.json`):** Hosted at `https://<domain>/actions.json` mapping frontend `pathPattern` routes to backend `apiPath` Action endpoints.
- **HTTP Contract:**
  - `OPTIONS` — must return `200 OK` with CORS headers on all Action routes **and** `actions.json`:
    - `Access-Control-Allow-Origin: *`
    - `Access-Control-Allow-Methods: GET,POST,PUT,OPTIONS`
    - `Access-Control-Allow-Headers: Content-Type, Authorization, Content-Encoding, Accept-Encoding`
  - `GET` — returns `ActionGetResponse` (`icon` absolute URL, `title`, `description`, `label` ≤ 5 words, optional `links.actions` with typed `parameters`).
  - `POST` — accepts `{ "account": "<USER_PUBKEY>" }` and returns `ActionPostResponse` (`transaction`: base64 unsigned tx, `message`).
- **Rendering & Sharing (`dial.to`):**
  - Format: `https://dial.to/?action=https%3A%2F%2Fyourdomain.com%2Fapi%2Factions%2F<slug>`
  - High-leverage Solana integration for Trading track: e.g., a one-click **"Execute Hedge / Rebalance"** or **"Capture xStock Arbitrage"** Blink generated directly from a CoinGecko-backed signal.

---

## 9. Pyth Network (Hermes V2 & Solana Pull Oracle)

- **Hermes V2 REST Endpoint:** `GET https://hermes.pyth.network/v2/updates/price/latest?ids[]=<HEX_FEED_ID>` (requires `Authorization: Bearer $PYTH_API_KEY` per current Pyth Hermes docs; verify whether public unauthenticated fallback is still active before relying on it).
- **Fixed-Point Math:** Both `price` and `conf` share `expo` (e.g., `expo = -5` means `value * 10^-5`). Also returns `ema_price` and `publish_time`.
- **Confidence Intervals (`±conf`):** Quantifies publisher disagreement / market uncertainty. Best practice: compute relative uncertainty `conf / price` and flag or halt execution when it exceeds a risk threshold.
- **Equities & Market Sessions:** Pyth publishes US equity feeds (`AAPL`, `NVDA`, `TSLA`, `SPY`, etc.) with session-dependent liquidity (`regular`, `preMarket`, `postMarket`, `overNight`, `closed`). During closed/after-hours sessions, `conf` widens or updates pause—making Pyth + CoinGecko Onchain DEX price an ideal dual-source **reference vs. on-chain premium/discount** engine for xStocks.
- **Solana On-Chain Usage:** Fetch binary VAA/update from Hermes and include it in the Solana transaction to the Pyth Solana Receiver program before reading the Price Update Account.

---

## 10. xStocks (Tokenized Equities & ETFs on Solana)

Issued by **Backed Finance** (Backed Assets (JE) Limited); 1:1 backed by underlying regulated equities/ETFs, composable across Solana DeFi (Jupiter, Raydium, Kamino) and Kraken.
- **Standard:** **Solana Token-2022** program using the **`scaledUiAmountConfig`** extension for stock splits and automatic dividend reinvestment (rebasing).
- **Canonical Mint Prefix:** Official xStock mints start with `Xs` and share mint authority `7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj`:
  - `AAPLx`: `XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp`
  - `NVDAx`: `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`
  - `TSLAx`: `XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`
  - `SPYx`: `XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`
- **Dividends & Corporate Actions:** No cash dividend payouts; net dividends (after ~30% US withholding tax) are reinvested by updating the Token-2022 UI amount multiplier.
- **24/7 DEX vs. Market-Hours Reference:** xStocks trade 24/7 on Solana DEXs, whereas traditional NYSE/NASDAQ order books close nights and weekends. This creates **genuine weekend/after-hours NAV drift and spread widening**—a prime real-world risk & premium-tracking problem explicitly invited by the Long Tail track mandate.

---

## 11. Critical Demo Traps & Mitigation Checklist

1. **Leaked API Keys (Instant Disqualification):** Never put `COINGECKO_PRO_API_KEY`, `JUPITER_API_KEY`, `HELIUS_API_KEY`, or `PYTH_API_KEY` in `NEXT_PUBLIC_*` / `VITE_*` client bundles or commit `.env`. Proxy all external calls through server routes and ship a clean `.env.example`.
2. **Token-2022 `scaledUiAmountConfig` Math Bugs (xStocks):** Reading raw SPL token balances without applying the Token-2022 UI multiplier produces wrong share counts and wrong portfolio PnL after a dividend rebase or split. Always read `uiAmount` / `scaledUiAmountConfig` from Token-2022 mint state.
3. **Weekend / After-Hours Equity Reference Staleness:** Comparing a live Saturday Solana DEX price for `NVDAx` against a frozen Friday 4:00 PM ET equity close without displaying market-session status and Pyth `conf` misleads users into thinking a weekend news move is "free arbitrage." Always display **market session state**, **last reference update age**, and **confidence band**.
4. **Public Solana RPC 429s During Judge Testing:** Hardcoding `api.mainnet-beta.solana.com` will cause broken demos when judges test your live URL. Use Helius (or configurable RPC) + server-side caching + Jupiter `/ultra/v1/holdings` fallback.
5. **CoinGecko WebSocket Credit Burn:** Each WebSocket message costs `0.1` credit. Subscribing to `OnchainTrade` (`G2`) across dozens of hot memecoin pools can silently drain the 500k monthly quota. Scope subscriptions to the active viewed pool and close idle sockets.
6. **Enterprise-Only Endpoint 403s:** Endpoints like `/coins/{id}/circulating_supply_chart` fail on Analyst keys. Test every endpoint against the actual hackathon Analyst key before freezing architecture.
7. **Dead Pool 404s / Missing Candle Gaps:** Survivorship-bias-free backtesters must handle low-activity pools with sparse OHLCV candles, zero-volume intervals, and `null` fields without crashing charts or producing `NaN` Sharpe/IL metrics.
8. **Devnet vs. Mainnet Liquidity Mismatch:** Jupiter routing and CoinGecko Onchain pools exist on **mainnet-beta**, not devnet. If demonstrating execution without spending real funds, use mainnet read-only quotes + simulation (`simulateTransaction`) or explicit **Paper Trading Mode** (expressly allowed by track FAQ) rather than broken devnet swaps.
9. **Stale Jupiter Quotes & Slippage Failures:** Solana quotes expire within seconds. Fetch `/ultra/v1/order` immediately prior to wallet signing and display price impact + Jupiter Shield warnings clearly.
10. **Missing Attribution & Unrunnable README:** Omitting visible `"Powered by Coingecko API"` / `"On-chain data provided by GeckoTerminal"` attribution or failing to let a judge run the app cleanly from `README.md` costs easy judging points (or triggers disqualification).

## Shortlist dependencies checked in official docs

- Pool liquidity events expose add and remove events, amounts, transaction hashes, and cursor pagination. The documented endpoint is `GET /onchain/networks/{network}/pools/{pool_address}/liquidity_events`. These fields can locate a withdrawal and let the app join it to Solana RPC pre/post balances. Exact plan access and supported pool coverage are pending the Phase 4 check. [Pool liquidity events](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address) ? [Solana getTransaction](https://solana.com/developers/docs/rpc/http/gettransaction)
- CoinGecko documents top pools for a mint, current and time-range pool trades, and pool OHLCV. These supply the independent market observations for Settlement Currency Check. A reference derived from USDC alone can be presented in USDC-equivalent units, with a separate independently sourced USD anchor required for USD labels. [Top pools](https://docs.coingecko.com/reference/top-pools-contract-address) ? [Range trades](https://docs.coingecko.com/reference/pool-trades-contract-address-range) ? [Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)
- Jupiter documents the current Swap API and a Metis quote guide that supports DEX exclusions. The required free-tier route, auth, capture timing and quote coverage should be checked with a new live request in Phase 4. [Jupiter Swap API](https://developers.jup.ag/docs/swap) ? [Metis quote guide](https://developers.jup.ag/docs/guides/how-to-build-a-custom-swap-with-metis)
- OnchainNewToken streams new token and graduation events. It is an additional documented surface to check if a future proposal depends on migration events. Hackathon precedent is not verified. [OnchainNewToken](https://docs.coingecko.com/websocket/onchainnewtoken)
