# Reopened Trading research

**Status 10 Dec 12:50 TR: Limit Sell Evidence is NO-GO as framed.** A recount with a seller-side metric (USD traded at or above the floor) found 2 thin touches of 11 at a $1,000 ticket, not 9 of 11, and 5 of 11 at $5,000. The long-tail case was not assessable. See the correction at the top of [limit-sell-evidence-report.md](limit-sell-evidence-report.md). No idea in this repo has passed a real-data go/no-go.

**Recommendation.** Keep Settlement Currency Check and Liquidity Withdrawal Replay out of Phase 6, and drop Execution Window / Clip Sizer due to direct overlap with `sailenceresw/steward`. Advance **Limit Sell Evidence** ("Chart Touch vs. Sell Fill") to the Phase 5 build-approval gate after upgrading the probe to dominant pools, multi-DEX Solana vault delta verification, Token-2022 `scaledUiAmountConfig` precision, and live Jupiter quote/Trigger checks. [Full Phase 4 report](limit-sell-evidence-report.md) · [Run JSON](data/limit-sell-evidence-run.json)

## Prior Candidates (Preserved Status)

- **Settlement Currency Check (Out / Insufficient Data):** Preserved [0-of-56 matched-trade result](settlement-currency-check-report.md). Follow-up 15-minute OHLCV screen (26 Nov–9 Dec 2026 UTC across SOL/USDC, SOL/USDT, and USDT/USDC; 6 HTTP 200 Pro requests, 6 credits; median `1,300.5 ms`, p95 `4,360 ms` **measured via WARP**) found **1,332** common positive-volume intervals and **0 threshold-clearing price-range separations** at 1, 10, or 100 SOL. [Pool OHLCV docs](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)
- **Liquidity Withdrawal Replay (Out / Rejected):** Required liquidity events do not document Raydium support, and `TailProof` already demonstrates the closest replay on supported PumpSwap/Meteora pools. [Backup report](liquidity-withdrawal-replay-report.md) · [CoinGecko coverage](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address) · [TailProof](https://github.com/jeffrey-graham/tailproof-solana)
- **Execution Window / Clip Sizer (Out / Rejected):** `sailenceresw/steward` directly covers long-tail tranche exit schedules, days-to-exit pacing, and fill scoring. [Steward](https://github.com/sailenceresw/steward)

## Upgraded Replacement: Limit Sell Evidence

A trader enters a Solana token (or connects/pastes a wallet to load active Jupiter Trigger limit sell orders), a target limit floor price, and a ticket size. The tool checks dominant-pool 5-minute CoinGecko OHLCV for candle touches, decomposes `trades/range` during the touched candles into buys vs. sells at or above the floor (abstaining cleanly if `>600` trades), verifies a witness transaction's exact vault token delta on Solana mainnet RPC across Raydium V4 / Orca / PumpSwap, and compares against a live Jupiter Swap V2 quote ladder (`$20` vs. user size) while disclosing off-pool `JupiterZ` RFQ routing.

### Dominant-Pool Probe Verdict (10 Dec 2026)

```powershell
python -u research/scripts/limit-sell-evidence.py
```

All five predeclared Go/No-Go criteria passed using **30 CoinGecko REST credits** (`30/30` HTTP 200; median `695.5 ms`, p95 `1,858 ms` **measured via WARP**; **3–5 credits** per single-token audit):

| Market (Tier) | Dominant Pool Checked | Assessable (of 4) | Touched & Complete | `buy_only_touch` | `no_comparable_sell_1k` | `observed_sell_1k` (Contrast) | Max Live Size Penalty vs `$20` |
|---|---|---:|---:|---:|---:|---:|---|
| **WIF** (major) | Raydium WIF/SOL (`$3.39M`, #1) | 4 | 3 | 0 | 2 (`$32.58`, `$721.36`) | 1 (`$1,540.58`) | `2.99 bps` (`JupiterZ` RFQ) |
| **FARTCOIN** (major) | Raydium Fartcoin/SOL (`$3.68M`, #1) | 4 | 3 | 1 (`00:00`, `48.6 bps` gap) | 1 (`$0.05`) | 1 (`$3,844.96`) | `1.49 bps` (`JupiterZ` RFQ) |
| **POPCAT** (major) | Raydium POPCAT/SOL (`$2.01M`, #1) | 3 | 1 | 1 (`00:00`, 0 sells) | 0 | 0 | — |
| **NVDAx** (xstock) | Raydium CLMM NVDAx/USDC (`$2.40M`, #1) | 3 | 2 | 0 | 2 (`$400.86`, `$597.53`) | 0 | `1.23 bps` (`JupiterZ` at `$5k`; `1.0017x` Token-2022) |
| **SPCXx** (xstock) | Orca SPCXx/USDC (`$140.3k`, #3) | 4 | 1 | 0 | 1 (`$19.14`) | 0 | — |
| **FUNNY** (longtail) | PumpSwap FUNNY/SOL (`$40.4k`, #1) | 2 | 1 | 1 (`04:00`, `119.8 bps` gap) | 0 | 0 | **`1,932.39 bps` (`-19.32%`)** on-chain AMM at `$5k` |
| **Total** | **6 markets (3 tiers)** | **20 / 24** | **11** | **3** | **6** | **2** | **3/3 DEX witness txs exact; Trigger API HTTP 200** |

*Note on excluded windows:* 4 of 24 scheduled windows were excluded rather than guessed (`NVDAx` 06:00, `FUNNY` 00:00, `FUNNY` 06:00 exceeded the 600-trade 2-page cap; `POPCAT` 04:00 lacked 5 baseline candles).

## Sibling Check

Read `../longtail-analytics/research/README.md`, `../longtail-analytics/research/idea-candidates.md`, `../longtail-agents/research/README.md`, and `../longtail-agents/research/idea-candidates.md` on 10 Dec 2026:
- **Analytics:** `Priced In` (exchange listing announcements vs. Solana pool moves and pre-announcement buyers).
- **Agents:** `Unlock Radar` (Solana vesting cliff market warnings + confirmed post-cliff withdrawal follow-ups).
- **Trading (`Limit Sell Evidence`):** Audits historical buy-wick vs. sell-fill evidence at a user-chosen limit floor and compares against live Jupiter size impact and open Jupiter Trigger sell orders. Zero mechanism or product overlap.
