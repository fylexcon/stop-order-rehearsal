# Limit Sell Evidence — Phase 4 Deep Check

## Correction (10 Dec 2026, 12:50 TR): the headline below does not hold

**Revised verdict: NO-GO as framed.** The original gap metric counted windows with no large *sell* print. For a limit sell, that is the wrong test. A buy printing at or above the floor means the pool price was above the floor, which is exactly when a resting sell could fill. A missing sell print only shows that no one else sold.

Recount with a seller-side metric: USD volume of all trades (buys + sells) with execution price at or above the floor, over the full 30-minute window. This is a proxy for the depth a seller could have hit above the floor, not a fill model. Command: `python research/scripts/limit-sell-recount.py` → [data/limit-sell-recount.json](data/limit-sell-recount.json). 23 CoinGecko credits, 23/23 HTTP 200, median 1,471 ms, measured via WARP.

| Window | Buy $ ≥ floor | Sell $ ≥ floor | Total $ ≥ floor | Thin vs $1k | Thin vs $5k |
|---|---:|---:|---:|---|---|
| WIF 00:00 | 6,131.52 | 52.64 | 6,184.16 | no | no |
| WIF 02:00 | 5,634.74 | 735.15 | 6,369.88 | no | no |
| WIF 04:00 | 6,699.14 | 3,371.65 | 10,070.78 | no | no |
| FARTCOIN 00:00 | 1,795.67 | 0 | 1,795.67 | no | **yes** |
| FARTCOIN 04:00 | 15,093.42 | 8,198.87 | 23,292.28 | no | no |
| FARTCOIN 06:00 | 8,976.31 | 0.05 | 8,976.36 | no | no |
| POPCAT 00:00 | 0.72 | 0 | 0.72 | **yes** | **yes** |
| NVDAx 00:00 | 30.72 | 2,104.68 | 2,135.41 | no | **yes** |
| NVDAx 04:00 | 5,112.73 | 1,042.41 | 6,155.14 | no | no |
| NVDAx 06:00 | 1,830.00 | 2,108.21 | 3,938.21 | no | **yes** |
| SPCXx 06:00 | 0 | 19.14 | 19.14 | **yes** | **yes** |
| FUNNY 00:00 / 04:00 / 06:00 | — | — | — | abstain (900-trade cap) | abstain |

- **At a $1,000 ticket: 2 thin of 11 assessable touches** (POPCAT, SPCXx), not 9 of 11. SPCXx used the rank #3 pool (6.82% of top-5 reserve), so only one thin window is on a dominant pool.
- **At $5,000: 5 thin of 11.** This is the only size where the signal is common in this sample.
- **The long-tail case (FUNNY) is unassessed.** All three touched windows hit the 900-trade cap.
- **Sample:** 11 touches from one 6.5-hour span on 10 Dec. This is far too small to measure frequency.

Other corrections to the text below:
1. **"Predeclared" is not accurate.** The thresholds were written into the script after ad-hoc probes had already read the same pools and windows. Two of the five criteria (Trigger API returns 200; credits ≤ 35) are not kill tests. Treat them as criteria set after an exploratory look.
2. **The open Trigger order audit is unverified.** `getTriggerOrders` was called only with the system-program address and returned an empty list. No wallet with real active orders was tested. It is also a second flow. Collision rows that rely on it as the differentiator are weaker than stated.
3. **"Dominant pools" is wrong for SPCXx** (see above).
4. **Independent review** agreed with NO-GO. It called the corrected measure a loose upper bound on flow, not a fill model: AMM price impact, buyer dollars are not what a seller can take out, and 30 minutes of trading is not depth available at one moment. So the thin results are credible and the not-thin results are weak. It found the recount script correct. On the narrow "touch depth" version it said no: its data is weakest on small tokens, where it matters most.

The original text follows unchanged for the record.

---

**Original verdict (superseded).** Conditional **GO** to the Phase 5 build-approval gate for **Limit Sell Evidence** ("Chart Touch vs. Sell Fill"). Across 24 scheduled 30-minute windows in 6 dominant Solana pools (majors, Token-2022 xStocks, and a long-tail PumpSwap token), **20 windows were assessable**, **11 touched the 0.5% test floor**, **9 of 11 touched windows lacked a `$1,000+` sell print** (`3` buy-only touches + `6` with sells strictly under `$1,000`), and **2 contrast windows** (`WIF` 04:00 UTC `$1,540.58`, `FARTCOIN` 04:00 UTC `$3,844.96`) confirmed real `$1,000+` fills when sellers did clear the floor. Three CoinGecko witness transactions verified 1:1 on Solana mainnet RPC across Raydium V4, Orca, and PumpSwap (`abs_diff <= 1e-8`), Jupiter's live quote ladder measured a **450.54 bps (`$1,000`)** to **1,932.39 bps (`$5,000`)** size penalty on `FUNNY` (on-chain AMM routing) alongside explicit `JupiterZ` off-pool RFQ routing on `WIF`/`FARTCOIN`/`NVDAx`, and Jupiter Trigger `getTriggerOrders` returned HTTP 200 keyless. [Run output](data/limit-sell-evidence-run.json) · [Probe script](scripts/limit-sell-evidence.py)

*Prior Phase 4 results preserved unchanged:* [Settlement Currency Check](settlement-currency-check-report.md) (`0/56` matched trades; `0/1,332` OHLCV range separations) and [Liquidity Withdrawal Replay](liquidity-withdrawal-replay-report.md) (Raydium unsupported on `liquidity_events` + `TailProof` collision) remain rejected. Execution Window / Clip Sizer is also rejected below due to direct collision with `sailenceresw/steward`.

---

## 1. Problem Reality, Predeclared Kill Test, and Honesty Boundaries

### Real User Pain
Solana DEX limit orders execute through keeper bots checking AMM/aggregator feasibility at zero negative slippage relative to the order's limit floor, not a centralized limit-order FIFO queue. Traders repeatedly report seeing a chart candle wick touch or cross their sell price without filling their Jupiter limit order:
- User report on `r/jupiterexchange`: limit order hit on chart without execution due to keeper execution / slippage constraints ([r/jupiterexchange thread](https://www.reddit.com/r/jupiterexchange/comments/1l9xro1)).
- User report on `r/solana`: limit sell untouched while chart wicked through target price ([r/solana thread](https://www.reddit.com/r/solana/comments/1ao8hpa)).
- Jupiter Trigger documentation explicitly distinguishes trigger price from executable AMM liquidity / keeper fulfillment ([Jupiter Trigger docs](https://developers.jup.ag/docs/trigger)).
- Broader prevalence of unfilled user limit orders across all Jupiter users is **not verified** in public counts; our probe tests the measurable supply-side mechanism (how often chart touches on dominant pools actually coincide with comparable-size sell fills versus buy-driven wicks or small trades).

### Predeclared Go/No-Go Results (10 Dec 2026)

| Criterion | Predeclared Threshold | Measured Result | Status |
|---|---|---|---|
| Assessable windows & tier coverage | `>= 12` windows across `>= 4` markets incl. `>= 1` xStock & `>= 1` long-tail AMM | **20 / 24** assessable across **6** markets (`major`, `xstock`, `longtail`) | **PASS** |
| Gap vs. contrast discrimination | `>= 4` touched windows lacking `$1k+` sell AND `>= 1` contrast window with `$1k+` sell | **9** gap windows (`3` buy-only + `6` sub-`$1k`) AND **2** contrast (`WIF`, `FARTCOIN` 04:00) | **PASS** |
| Multi-DEX Solana witness RPC proof | `>= 2` verified witness txs across `>= 2` DEX types (`err: null`, pool in keys, vault delta match) | **3 / 3** verified across `raydium`, `orca`, `pumpswap` (`abs_diff = 0`) | **PASS** |
| Long-tail size penalty & Trigger API | On-chain AMM penalty `>= 100 bps` vs `$20` quote AND `getTriggerOrders` HTTP `200` | **450.54 bps** (`$1k`) / **1,932.39 bps** (`$5k`) on `FUNNY`; Trigger API **HTTP 200** | **PASS** |
| CoinGecko credit efficiency | Total probe `<= 35` REST credits; per-token audit `<= 5` credits | **30** REST credits total (**30/30** HTTP 200); **3–5** credits per token audit | **PASS** |

### What Would Kill This Idea (and Statistical Honesty Boundaries)
- **What would kill it:** If dominant-pool touches almost always showed large sells (no gap), if CoinGecko `trades/range` could not separate directional sells from buys on dominant pools, if RPC vault balance verification failed, or if an existing Long Tail repo already built the exact chart-touch vs. same-side sell-print + Trigger-order evidence flow. None of those kill triggers fired.
- **Strict honesty boundaries enforced in product design:**
  1. **Absence of a recorded sell is NOT proof a fill was impossible.** Another pool, a private market maker, or an off-pool RFQ (`JupiterZ`) might have filled a seller, or there may simply have been no seller waiting at that moment. Every audit verdict says *"no recorded sell >= $X observed in this pool during touched candle(s)"*, never *"your order could not have filled"*.
  2. **Buy-driven wick vs. sell-print gap.** When `buy_wick_gap_bps > 0`, the UI explicitly labels that buys pushed the candle high up to `$H` while the highest recorded sell in that pool only reached `$S` (`gap` bps lower).
  3. **Incomplete trade pages = abstain.** Whenever `trades/range` hits the 2-page (600-trade) cap with `next_cursor` still non-null (as happened on 3 high-frequency windows: `NVDAx` 06:00, `FUNNY` 00:00, `FUNNY` 06:00), the app must display **"Incomplete trade sample (>600 trades); gap check abstained"** rather than reporting zero comparable sells.
  4. **Off-pool `JupiterZ` RFQ disclosure.** Live Jupiter Swap V2 quotes for `WIF`, `FARTCOIN`, and `$5,000 NVDAx` routed via `JupiterZ` (off-pool RFQ), whereas `FUNNY` routed strictly via on-chain AMMs. Whenever `routePlan` includes `JupiterZ`, the UI must explicitly flag that live execution uses off-pool RFQ liquidity not reflected in single-pool AMM prints.

---

## 2. Deeper Collision Search

### Search Queries & Exact Counts (10 Dec 2026)

| Surface | Query / Command | Returned Count / Outcome | Nearest Matches |
|---|---|---|---|
| GitHub repos (`created >= 2026-12-01`) | `gh search repos "coingecko limit" --created=">=2026-12-01"` | **0** repos | None |
| GitHub repos (`created >= 2026-12-01`) | `gh search repos "coingecko trigger" --created=">=2026-12-01"` | **0** repos | None |
| GitHub repos (`created >= 2026-12-01`) | `gh search repos "solana wick" --created=">=2026-12-01"` | **0** repos | None |
| GitHub repos (`created >= 2026-12-01`) | `gh search repos "coingecko solana"` + `"long-tail solana"` (top 30 each) | **60+** Long Tail repos sampled | `sailenceresw/steward`, `firgisotya/solana-pool-evidence`, `neuralmint/tidepool`, `hhddyhiid/soundings`, `Story91/fill-truth`, `jeffrey-graham/tailproof-solana` |
| GitHub code API | `gh api "search/code?q=%22getTriggerOrders%22+solana"` | **150** code files (`incomplete_results: false`) | Official Jupiter DevRel TS examples, `mango-v4-ui`, `jupiter-mcp` (CRUD/display, not historical candle-touch vs sell-print audit) |
| GitHub code API | `gh api "search/code?q=%22trades%2Frange%22+coingecko"` | **70** code files (`incomplete_results: false`) | `sailenceresw/steward`, `jeffrey-graham/tailproof-solana`, `Divine572/binwise` (used for backtesting/exit scheduling, not wick-vs-sell limit verification) |
| GitHub code API | `gh api "search/code?q=%22limit+order%22+coingecko+solana"` | **7,312** code files (`incomplete_results: false`) | Generic Solana skill docs & token registries in top 5 |
| Web search | `"jupiter" limit order "not filled" OR "didn't fill" chart wick price impact solana tool` | Guides & Reddit threads only; **0** matching interactive evidence tools | HideFi & DarkGeneral blog explainers; Jupiter Trigger docs |
| Superteam Earn API | `GET /api/listings/f5f5e52f-.../submission-count/` & roster | **277** total entries (08:58 TR); authenticated submission list **HTTP 401** | Individual unsubmitted/private entries not visible via Earn API |

### Mechanism Collision Matrix

| Closest Project / Source | What It Actually Does | Mechanism Boundary vs. Limit Sell Evidence |
|---|---|---|
| **`sailenceresw/steward`** ([GitHub](https://github.com/sailenceresw/steward)) | Exit desk for long-tail tokens: calculates realizable value, days to exit, tranches bags across a week, scores fills. | **Kills Execution Window / Clip Sizer** (`A5`). Does NOT check whether historical chart wicks had same-side sell prints or audit open Jupiter Trigger orders. |
| **`firgisotya/solana-pool-evidence`** ([GitHub](https://github.com/firgisotya/solana-pool-evidence)) | Compares trending Solana pool snapshots with RPC account existence / program ownership. | Pool registry verification only; zero OHLCV candle touch, directional sell-size filtering, or Jupiter order analysis. |
| **`neuralmint/tidepool`** ([GitHub](https://github.com/neuralmint/tidepool)) | Static balance-based exit ladder & liquidity coverage ratio for current wallet holdings. | Spot exit capacity snapshot; does not test whether a past price touch had sell-side fills or compute live limit-order trigger buffers. |
| **`hhddyhiid/soundings`** ([GitHub](https://github.com/hhddyhiid/soundings)) | Derives exit sell-size limits from current Jupiter quote ladders. | Overlaps our *live* quote ladder concept, so the live Jupiter check is strictly secondary context paired with the *historical* CoinGecko candle-touch vs sell-print proof and open Trigger order audit. |
| **`Story91/fill-truth`** ([GitHub](https://github.com/Story91/fill-truth)) | Audits *already-executed* wallet swaps against arrival prices (Listing Prompt #4). | Retrospective post-trade slippage receipt; Limit Sell Evidence evaluates *unfilled / planned* limit floors before or while an order rests open. |
| **`jeffrey-graham/tailproof-solana`** ([GitHub](https://github.com/jeffrey-graham/tailproof-solana)) | Survivorship-free backtester & PumpSwap/Meteora LP rug forensics (`liquidity_events`). | Strategy backtester; does not decompose candle wicks into buy vs. sell prints or audit Jupiter Trigger orders. |
| **Jup Orderbook** ([juporderbook.com](https://juporderbook.com/)) & **Datastore** ([datastore.sh](https://datastore.sh/analytics/jupiter-orders)) | Lists open/historical Jupiter Trigger orders across the market. | Shows escrowed/settled Trigger orders, not whether a DEX chart wick had matching AMM sell prints or what live AMM size impact adds to a user's floor. |
| **Swoopr** ([getswoopr.com](https://www.getswoopr.com/markets/execution/orders-routing-and-fill-quality/limit-order-fill-simulator/)) | Order-book fill probability simulator from synthetic book parameters. | Order-book model; emits probabilities from synthetic inputs rather than verified CoinGecko AMM prints + Solana RPC receipts. |
| **HideFi / DarkGeneral** ([HideFi](https://hidefi.com/guides/jupiter-limit-order-not-executed/), [DarkGeneral](https://darkgeneral.com/blog/solana-limit-orders-jupiter-explained)) | Static blog guides explaining why Jupiter limit orders miss wicks. | Prose only; no interactive token/pool/wallet tool. |
| **Trading Builder Kit Recipe** ([here.now](https://faint-thicket-5vqq.here.now/recipes/trading-screener/)) | Megafilter pool screener + smart-money `top_traders` + Buy/Watch/Avoid log. | Token discovery screener; shares zero mechanism with wick-vs-sell print verification or Trigger order auditing. |

---

## 3. Real-Data Feasibility (`limit-sell-evidence.py`)

Command executed (all network latencies **measured via WARP**):
```powershell
python -u research/scripts/limit-sell-evidence.py
```

### CoinGecko Endpoints, Credits, and Latency
- **Endpoints per single-token user audit:**
  1. `GET /onchain/networks/solana/tokens/{mint}/pools?page=1` (**1 credit**) — verifies dominant pool selection and reserve/volume share.
  2. `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=5&limit=140&currency=usd&token=base` (**1 credit**) — detects candle touches at or above user floor `F` (verifying `meta.base.address == mint`).
  3. `GET /onchain/networks/solana/pools/{pool}/trades/range?from=..&to=..&per_page=300` (**1–2 credits per touched cluster**, max 2 pages) — classifies directional swaps (`from_token_address == mint` sells vs `to_token_address == mint` buys), USD prices, and sizes.
- **Total credits for full 6-market / 24-window probe:** **30 requests, 30 HTTP 200, 30 estimated REST credits**.
- **Single-token live audit budget:** **3–5 REST credits** (and 0 credits on cache hit with 30–60s server TTL cache).
- **CoinGecko latency (measured via WARP):** median **695.5 ms**, p95 **1,858 ms**.

### Pool Dominance & Window-by-Window Results (10 Dec 2026, 00:00–06:30 UTC)

| Market (Tier) | Dominant Pool (Rank, Top-5 Share, TVL) | 00:00 UTC | 02:00 UTC | 04:00 UTC | 06:00 UTC |
|---|---|---|---|---|---|
| **WIF** (major) | `EP2ib6...` Raydium WIF/SOL (#1, 96.63%, `$3.39M`) | `no_comparable_sell_1k` (38B/2S at floor; max sell `$32.58`; gap `73.72 bps`) | `no_comparable_sell_1k` (50B/2S at floor; max sell `$721.36`; gap `55.70 bps`) | **`observed_sell_1k`** (max sell **`$1,540.58`**, sum `$3,371.65`; gap `28.32 bps`) | `no_touch` |
| **FARTCOIN** (major) | `Bzc9NZ...` Raydium Fartcoin/SOL (#1, 85.76%, `$3.68M`) | **`buy_only_touch`** (9B at floor, **0 sells >= floor**; gap `48.61 bps`) | `no_touch` | **`observed_sell_1k`** (2 sells >= `$1k`, max **`$3,844.96`**, sum `$8,198.87`; gap `33.87 bps`) | `no_comparable_sell_1k` (24B/1S at floor; max sell `$0.05`; gap `76.28 bps`) |
| **POPCAT** (major) | `FRhB8L...` Raydium POPCAT/SOL (#1, 80.20%, `$2.01M`) | **`buy_only_touch`** (1B at floor, **0 sells**) | `no_touch` | `insufficient_candles` | `no_touch` |
| **NVDAx** (xstock) | `49iMat...` Raydium CLMM NVDAx/USDC (#1, 67.60%, `$2.40M`) | `no_comparable_sell_1k` (18S at floor, max `$400.86`, sum `$2,104.68`; gap `0.00 bps`) | `no_touch` | `no_comparable_sell_1k` (23B/4S at floor, max `$597.53`, sum `$1,042.41`; gap `0.00 bps`) | `incomplete_trade_pages` (`>600` rows; abstained) |
| **SPCXx** (xstock) | `ASAxmE...` Orca SPCXx/USDC (#3, 6.82%, `$140.3k`) | `no_touch` | `no_touch` | `no_touch` | `no_comparable_sell_1k` (0B/1S at floor, max **`$19.14`**; gap `0.00 bps`) |
| **FUNNY** (longtail) | `DNbigx...` PumpSwap FUNNY/SOL (#1, 99.91%, `$40.4k`) | `incomplete_trade_pages` (`>600` rows; abstained) | `no_touch` | **`buy_only_touch`** (31B at floor, **0 sells >= floor**; gap **`119.77 bps`**) | `incomplete_trade_pages` (`>600` rows; abstained) |

*(Note: `SPCXx`'s direct Orca USDC pool is rank #3 / 6.82% of SPCXx reserve on page 1; the product UI should default to the rank #1 pool by USD reserve unless the user explicitly selects another direct USDC pool.)*

### Solana RPC Verification (`getMultipleAccounts` & Multi-DEX `getTransaction`)
- **Mint & Token-2022 precision (`getMultipleAccounts`, 570 ms measured via WARP):**
  - `WIF` (`spl-token`, `6` dec), `FARTCOIN` (`spl-token`, `6` dec), `POPCAT` (`spl-token`, `9` dec), `FUNNY` (`spl-token-2022`, `6` dec, no `scaledUiAmountConfig`).
  - `NVDAx` (`spl-token-2022`, `8` dec, `scaledUiAmountConfig` multiplier **`1.001701196801074`**) and `SPCXx` (`spl-token-2022`, `8` dec, multiplier `1`). Applying the Token-2022 `scaledUiAmountConfig` multiplier avoids share-count drift on dividend-rebased xStocks.
- **Multi-DEX witness transaction verification (3/3 exact vault balance matches):**

| Market (DEX) | Side & UTC | Tx Signature (Solscan) | Slot | Vault Owner Checked | CoinGecko Tokens | RPC Vault Delta | Latency (WARP) |
|---|---|---|---|---|---|---|---|
| **WIF** (`raydium`) | Sell, `00:00` | [`3xkReb...`](https://solscan.io/tx/3xkRebk9r2BN5wL6AzAEBWbPA9gB1W26HoTBWhi4pHdDmq8uH9PGj4V8KAy3EwviAhV9o7nEs8z8pyotPzu1S7C6) | `479594664` | `5Q544f...` (Raydium V4 Auth) | `281.586208` | `+281.586208` | `720 ms` |
| **SPCXx** (`orca`) | Sell, `06:00` | [`42fwsm...`](https://solscan.io/tx/42fwsmHWiSqvJg1F7yKvXnDEC1Ejq3uuzz8P2Tqy6bGBYyPUTL5rYdbHqDKso9KrXnYXaagY2Vj8QfFPNABL6FYK) | `479698931` | `ASAxmE...` (Orca Pool) | `0.13845479` | `+0.13845479` | `548 ms` |
| **FUNNY** (`pumpswap`) | Buy, `04:00` | [`2TMwen...`](https://solscan.io/tx/2TMwenDcDSJj5ki8SD1L1LxdHH2PzbYuuZSgwa42Bu2gdLeHArAJwHnmTzWaqH6z2kbayqQ9HWuTC6fuQWatEbfF) | `479658071` | `DNbigx...` (PumpSwap Pool) | `93.363627` | `-93.363627` | `585 ms` |

### Live Jupiter Swap V2 Quote Ladder & Keyless Trigger API
- **Jupiter Swap V2 (`/swap/v2/order`) ladder** across `$20`, `$1,000`, and `$5,000` -> `USDC`:

| Market | `$20` Effective Px & Route | `$1,000` Size Penalty vs `$20` | `$5,000` Size Penalty vs `$20` | RFQ Disclosure |
|---|---|---|---|---|
| **WIF** | `$0.120195` (`JupiterZ`, `1,871 ms`) | `0.14 bps` (`$998.95`, `JupiterZ`, `779 ms`) | `2.99 bps` (`$4,993.31`, `JupiterZ`, `1,600 ms`) | Off-pool `JupiterZ` RFQ |
| **FARTCOIN** | `$0.058816` (`JupiterZ`, `572 ms`) | `-0.20 bps` (`$995.39`, `JupiterZ`, `620 ms`) | `1.49 bps` (`$4,976.10`, `JupiterZ`, `573 ms`) | Off-pool `JupiterZ` RFQ |
| **NVDAx** | `$132.5359` (`Whirlpool`, `835 ms`) | `0.15 bps` (`Whirlpool + GoonFi V2`, `537 ms`) | `1.23 bps` (`JupiterZ`, `550 ms`) | On-chain up to `$1k`; `JupiterZ` at `$5k` |
| **FUNNY** | `$0.00038136` (`Pump.fun Amm + Raydium + Scorch + Obsidian`, `722 ms`) | **`450.54 bps` (`-4.51%`)** (`$939.24`, `Pump.fun Amm + Obsidian`, `1,574 ms`) | **`1,932.39 bps` (`-19.32%`)** (`$3,967.45`, `Pump.fun Amm + GoonFi V2 + Obsidian`, `1,160 ms`) | Pure on-chain AMM (NO RFQ) |

- **Jupiter Trigger API check:** `GET https://lite-api.jup.ag/trigger/v1/getTriggerOrders?user=11111111111111111111111111111111&orderStatus=active` returned **HTTP 200** with valid `{orders, totalPages, page, totalItems, user, orderStatus}` JSON in **2,120 ms measured via WARP** (no API key required).

---

## 4. Three-Minute Demo Plan & Offline Replay Fallback

| Time | Screen & Action | What Judges See | Fallback if Live APIs Fail |
|---|---|---|---|
| `0:00–0:35` | **Hero & Problem (`FARTCOIN` vs `WIF`)** | Enter `FARTCOIN` at `$0.058025` (00:00 UTC) -> `"Buy-only wick (+48.6 bps above sell ceiling; 0 sells >= floor)"`. Toggle `WIF` 04:00 UTC contrast -> `"$1,540.58 real sell observed"`. | Committed replay snapshot with original UTC timestamp banner (`2026-12-10T08:46Z`). |
| `0:35–1:15` | **On-chain Proof Drawer (`WIF` / `FUNNY`)** | Expand witness transaction (`3xkReb...` or `2TMwen...`). Shows live/cached Solana RPC slot, pool in accountKeys, and exact Raydium V4 / PumpSwap vault token delta matching CoinGecko to `0` difference. | Pre-verified RPC receipt fields stored inside replay fixture with Solscan link. |
| `1:15–2:00` | **Long-Tail Impact & xStocks (`FUNNY` & `NVDAx`)** | Run `FUNNY` at `$5,000` -> shows `119.77 bps` 04:00 buy-wick gap + live Jupiter ladder warning (**`-19.32%` / `1,932 bps` impact**, pure AMM, no RFQ). Switch to `NVDAx` to show Token-2022 `scaledUiAmountConfig` (`1.0017x`) + `JupiterZ` at `$5k` disclosure. | Cached ladder quote timestamped clearly; live quote card marked *"Replay snapshot — live quote paused"*. |
| `2:00–2:40` | **Open Trigger Order Audit (Solana Wallet)** | Paste a Solana address (or connect wallet via Wallet Standard) to query `lite-api.jup.ag/trigger/v1/getTriggerOrders`, auditing active sell orders' effective trigger buffer against dominant-pool fills and size impact. | Sample wallet fixture + live keyless Trigger API call shown side-by-side. |
| `2:40–3:00` | **Architecture & Attribution** | Show 3–5 CoinGecko credit counter per audit, incomplete-page abstention (`>600` trades), `Powered by CoinGecko API` / `On-chain data provided by GeckoTerminal` badges. | Built-in Replay Mode toggle cleanly demonstrates zero-key / offline safety. |

---

## 5. Product Path & First 10 Users

- **Who keeps using it after 22 Dec:** Active Jupiter Trigger limit-order traders on Solana mid-caps, PumpSwap/Raydium long-tail tokens, and Token-2022 xStocks (`NVDAx`, `TSLAx`, `SPCXx`) checking why an order didn't fill or sizing a resting limit sell before submitting it.
- **First 10 users (target outreach groups, zero commitments yet):**
  1. Five active Jupiter Trigger users recruited from `r/jupiterexchange` threads discussing missed wicks and Jupiter Discord support channels.
  2. Five Solana spot / xStock traders from Solana trading Telegram groups (including Turkish crypto communities as a bonus).
- **Monetization path (post-hackathon):** Free single-pool audit (within rate/cache budget); paid pro tier for multi-pool aggregation, Telegram/webhook alerts when an open Jupiter Trigger order sits inside a high-impact zone, and API access.

---

## 6. Judging Score & Track-Lens Assessment

| Criterion | Honest Score (/5) | Rationale & Risk |
|---|---|---|
| **Usefulness** | **4.0** | Answers a real, documented trader question (*"did sellers actually fill at my wick price for my ticket size, and how much size impact is my open order ignoring?"*). Niche compared to universal swap/portfolio tools. |
| **CoinGecko Data** | **4.5** | Uses `/tokens/{mint}/pools`, `/pools/{pool}/ohlcv/minute`, and `/pools/{pool}/trades/range` as the core directional evidence engine (~3–5 credits per token audit), impossible with standard RPC or Jupiter quotes alone. |
| **Execution** | **4.5** | Single-flow Next.js app with zero DB, zero custom Solana program, server-side key isolation, strict abstention on incomplete samples (`>600` trades), and committed real replay fixtures. |
| **Solana Integration** | **4.0** | `getMultipleAccounts` (including Token-2022 `scaledUiAmountConfig` multiplier math), multi-DEX `getTransaction` vault-delta verification (Raydium V4 authority, Orca, PumpSwap), live Jupiter Swap V2 ladder, and Wallet Standard / address-paste Jupiter Trigger `getTriggerOrders` auditing. Read-only (no signing/custody required, which is appropriate and safer here). |
| **Design & Demo** | **4.5** | Sharp contrast demo (`FARTCOIN` buy-only wick vs `WIF` real `$1.5k` sell vs `FUNNY` `-19.32%` on-chain size penalty) easily understood in 3 minutes. |
| **Track Lens (*"are the numbers right, and is the risk handled?"*)** | **4.5** | Exact `Decimal` + Token-2022 scaling math, Raydium V4 authority vault proof, explicit abstention on >600-trade windows, and explicit disclosure when `JupiterZ` RFQ bypasses on-chain AMMs. |

**Honest reasons it could lose among 277+ entries:**
1. Judges may prefer a wallet-signing trade-execution app over a read-only pre/post-order evidence tool unless the live Jupiter Trigger open-order audit feels directly actionable inside the trader's workflow.
2. Mega-cap limit fills routed off-pool via `JupiterZ` RFQ or spread across secondary pools are outside a single dominant pool's AMM trade feed, so the copy must never overclaim impossibility.
3. Single-pool `trades/range` hits the 600-trade (2-page) cap during bursty 5–25 minute spans on top-volume pools (`FUNNY` 00:00/06:00, `NVDAx` 06:00), requiring per-candle paging or honest abstention in the UI.
