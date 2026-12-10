# Telegram call channels: Follow-the-Call check

Research only. Go/no-go decision due 10 Dec 2026, 19:00 TR. No build without Selim's yes.

## 1. Kill criteria (declared 10 Dec 2026 ~13:15 TR, before any channel was read or any price fetched)

These rules are committed before the data run. They must not change after results are seen. If a rule cannot be applied as written, the report says so and counts that criterion as failed.

**Definitions**
- **Call:** a channel post that names one Solana token by mint address, or by $TICKER plus a link that resolves to one Solana mint (pump.fun, dexscreener, birdeye, GeckoTerminal, Solscan, Jupiter, Photon, GMGN, BullX and similar). A post naming several tokens counts once per token. Exit updates ("2x!", "TP hit") on an earlier call are not new calls.
- **Post time T:** the `datetime` on the public `t.me/s/<channel>` post, in UTC.
- **Pool:** the CoinGecko onchain pool for that mint with the highest `reserve_in_usd` among Solana pools, from `/onchain/networks/solana/tokens/{mint}/pools`.
- **Reference price P0:** the USD price of the first trade in that pool at or after T, from `/pools/{pool}/trades/range`.
- **Follower entry Pd:** the USD price of the first trade at or after T + d, for d = 30 s, 60 s, 5 min.
- **Exit price PX:** the USD close of the 1-minute OHLCV candle covering T + 60 min. This is one fixed horizon. No "best exit" picking.
- **Size cost:** for $100 and $1,000 tickets, one-way price impact from a constant-product estimate, size / (reserve_in_usd / 2). This is taken from the pool's current reserve, and the report labels it as such. It is applied on both entry and exit. Where a live Jupiter quote is available for the same mint and size, it is reported next to the estimate, not instead of it.
- **Outcomes:** R0 = PX / P0 − 1 (what the channel's timestamp implies). Rd,s = PX × (1 − cost_s) / (Pd × (1 + cost_s)) − 1 (what a follower at delay d and size s gets).
- **Material:** a call is material at (d, s) if |R0 − Rd,s| ≥ 10 percentage points, or if R0 > 0 and Rd,s ≤ 0.
- **Assessable:** a call is assessable if it has a pool, a trade at or after T within 10 minutes, and a 1-minute candle covering T + 60 min.

**Go/no-go criteria (all must pass)**

| # | Criterion | Pass if |
|---|---|---|
| K1 | Enough calls | At least one public channel gives ≥ 30 parseable Solana calls with timestamps from the last 14 days |
| K2 | Data coverage | ≥ 70% of parsed calls on the tested channel(s) are assessable |
| K3 | The effect is real | At d = 60 s and s = $1,000, ≥ 30% of assessable calls are material |
| K4 | It changes a decision | At d = 60 s and s = $1,000, ≥ 15% of assessable calls flip from R0 > 0 to Rd,s ≤ 0 |
| K5 | Budget | CoinGecko credits for the whole test ≤ 2,000 |
| K6 | Overlap guard | The product is a per-call execution check, not a channel leaderboard, and is distinct from Priced In and Unlock Radar (Section 2) |

If K1–K5 pass, the result is GO to Selim's build decision. If K3 passes but K4 fails, the result is "real but small". The report says so and recommends no-go unless Selim wants it anyway. Any other failure is NO-GO.

## 2. Overlap guard

**Priced In** (Analytics) asks whether price moved *before* a piece of news became public: it looks backwards from the announcement. **Unlock Radar** (Agents) warns about token unlocks. **Follow-the-Call** looks only *forward* from a call. It asks what a specific follower, acting after a given delay and at a given size, could actually have bought and held. The answer depends on that follower's latency and the pool's depth. A pre-call run-up is out of scope here and belongs to Priced In. The product is not a channel reputation score or leaderboard: the unit is one call and one trader's planned delay and size. The dropped "Call Auditor / channel scorecard" idea ranked channels, and this does not.

## 3. Channels

Scanned 5 active public Telegram channels without login via `https://t.me/s/<channel>` on 10 Dec 2026 (~11:05 UTC). All HTML pages were cached under `research/data/telegram-cache/`. The literal "Crypto Showcase" channel (`https://t.me/s/crypto_showcase_en`) is a general crypto news feed (0% memecoin calls); `Solana_Pumpfun_calls` is included below as the closest public Solana project-showcase channel.

| Rank | Channel | URL | Posts / day (7d) | % Parseable calls | % Solana (of calls) | 14d calls fetched | Notes |
|---|---|---|---|---|---|---|---|
| 1 | `spacemancallzsolana` | https://t.me/s/spacemancallzsolana | 32.4 | 17.6% (40/227) | 88.9% (40/45) | 52 | Human-curated calls; most posts include explicit mint CA + Dexscreener link + `$TICKER`. |
| 2 | `pumpfunearlytrending` | https://t.me/s/pumpfunearlytrending | 178.0* | 27.9% (67/240) | 100.0% (67/67) | 67* | Automated Pump.fun "New Trending" alerts; explicit `CA:` mint on every call; rest are 2x/3x updates. |
| 3 | `lowtaxsolana` | https://t.me/s/lowtaxsolana | 14.7 | 19.4% (20/103) | 100.0% (20/20) | 34 | Human-curated Solana calls; many posts give only lowercase Dexscreener pair URLs without raw mint. |
| 4 | `Solana_Pumpfun_calls` | https://t.me/s/Solana_Pumpfun_calls | 0.7 | 60.0% (3/5) | 100.0% (3/3) | 6 | Showcase-style project blurbs (website, X, CA/chart); too low volume for K1 alone. |
| 5 | `solana_calls_memecoins` | https://t.me/s/solana_calls_memecoins | 4.1 | 27.6% (8/29) | 100.0% (8/8) | 16 | Includes TP targets and mints, but posts appear to be retroactive VIP-tease recaps (followed seconds later by "+2000%" profit posts). Excluded from testing. |

*\*`pumpfunearlytrending` posts ~178 times/day; the 240-post sample spans 1.35 days (12 pages) and already yields 67 parseable Solana calls.*

**Selected for the feasibility run:** Ranks #1 (`spacemancallzsolana`) and #2 (`pumpfunearlytrending`), giving both a human-curated caller and a high-volume automated alert channel with explicit Solana mints.

## 4. Feasibility run

**Input dataset:** 40 recent Solana calls parsed from `spacemancallzsolana` (25 calls, 6–10 Dec 2026) and `pumpfunearlytrending` (15 calls, 10 Dec 2026), all at least 75 minutes old at run time, saved in `research/data/telegram-calls.csv`.

**Exact command run:**
```bash
python research/scripts/telegram-follow-the-call.py
```

**Output file:** `research/data/telegram-follow-the-call.json`. All CoinGecko and Jupiter responses were cached under `research/data/telegram-cache/`.

### Kill criteria results (K1–K6)

| # | Criterion | Threshold | Measured value | Result |
|---|---|---|---|---|
| K1 | Enough calls | ≥ 30 parseable Solana calls in last 14d (≥ 1 channel) | `spacemancallzsolana`: 52 calls in 14d; `pumpfunearlytrending`: 67 in 1.35d; 40 parsed into CSV | **PASS** |
| K2 | Data coverage | ≥ 70% of parsed calls assessable | 17 / 40 assessable (**42.5%**): `spacemancallzsolana` 11/25 (44.0%), `pumpfunearlytrending` 6/15 (40.0%) | **FAIL** |
| K3 | The effect is real | ≥ 30% material at `d = 60 s`, `s = $1,000` | 13 / 17 assessable (**76.5%**) | **PASS** |
| K4 | It changes a decision | ≥ 15% flipped (`R0 > 0` → `Rd,s ≤ 0`) at `d = 60 s`, `s = $1,000` | 3 / 17 assessable (**17.6%**) | **PASS** |
| K5 | Budget | ≤ 2,000 CoinGecko credits | 161 credits in final run (222 unique CoinGecko responses cached across the full session, incl. an aborted first pass) | **PASS** |
| K6 | Overlap guard | Per-call execution check, not a leaderboard | Supported: impact varies by token pool depth ($1.2k–$22.0k), delay, and ticket size; strictly forward-looking from `T` | **PASS** |

**Why K2 failed:** Out of 40 calls, 23 were not assessable:
- **16 (40.0%)** had no 1-minute OHLCV candle covering `T + 60 min` (zero trades in that exact minute; most had already gone sporadic or illiquid 10–50 minutes after the call).
- **5 (12.5%)** had no trade within 10 minutes of `T` on their highest-reserve CoinGecko pool.
- **2 (5.0%)** hit transient CoinGecko `URLError` transport failures over WARP. Even if both were assessable, coverage would be 19/40 (47.5%), still well below 70%.

### Delay and size impact (17 assessable calls)

- **Median `R0` (timestamp return):** **-35.7%**
- **Median `R60s,$1k` (follower return at 60 s, $1,000):** **-69.7%** (a -34.0 percentage-point drop)

| Delay `d` | Size `s` | Median `Rd,s` | Material (`n` / 17) | % Material | Flipped (`n` / 17) | % Flipped |
|---|---|---|---|---|---|---|
| 30 s | $100 | -34.7% | 6 / 17 | 35.3% | 2 / 17 | 11.8% |
| 30 s | $1,000 | -69.7% | 13 / 17 | 76.5% | 2 / 17 | 11.8% |
| 60 s | $100 | -32.9% | 7 / 17 | 41.2% | 2 / 17 | 11.8% |
| 60 s | $1,000 | -69.7% | 13 / 17 | 76.5% | 3 / 17 | 17.6% |
| 300 s | $100 | -46.7% | 12 / 17 | 70.6% | 1 / 17 | 5.9% |
| 300 s | $1,000 | -81.1% | 12 / 17 | 70.6% | 3 / 17 | 17.6% |

*Caveat on size cost:* Per Section 1, `cost_s = s / (reserve_in_usd / 2)` uses the pool's **current** reserve at fetch time. Because micro-cap memecoins often lose liquidity after a call, current reserves ($1,189–$22,038) can overstate historical $1,000 price impact. Live Jupiter $1,000 quotes (`priceImpactPct`) on the same 17 mints ranged from 13.1% to 46.9% one-way (vs 9.1%–168.3% from the constant-product estimate). Even at `s = $100`, 41.2% of calls were material at `d = 60 s` and 70.6% at `d = 300 s`.

### Example calls

| Token | Post URL | Mint | Current reserve | `P0` | `P60` | `PX` | `R0` | `R60s,$1k` | Const-prod `cost_$1k` / Live Jupiter `priceImpactPct` | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|
| `$INU` | https://t.me/spacemancallzsolana/29813 | `HE4hYXZBft5FB4wBWhEWrVx8rh8YUiJ8iq7L3KsT3YPA` | $4,131 | $0.00001606 | $0.00002658 | $0.00006326 | +293.9% | -17.3% | 48.4% / 32.7% | Material + **Flipped** |
| `$BUNKCARD` | https://t.me/spacemancallzsolana/29784 | `HfDxB8dNHYkxvErseqguTugvsBg4Xuicw3N1S4Qwpump` | $2,310 | $0.00001361 | $0.00001492 | $0.00001634 | +20.1% | -92.1% | 86.6% / 23.2% | Material + **Flipped** |
| `$PINU` | https://t.me/spacemancallzsolana/29743 | `GocXFZi8bRbybVKwC6AwbDJFYba5e4XrN7Yeorbupump` | $4,360 | $0.00004543 | $0.00005684 | $0.00019474 | +328.6% | +27.1% | 45.9% / 28.7% | Material (-301.5 pp drag) |

### Credits and latency

- **CoinGecko credits:** 161 REST credits in the final run (31 cache hits; 222 unique CoinGecko responses cached on disk across the full session, well below the 1,900 run cap and 2,000 K5 cap).
- **CoinGecko latency (measured via WARP):** median 1,580 ms, p95 7,382 ms (163 requests: 161 HTTP 200, 2 transport errors).
- **Jupiter quote latency (measured via WARP):** median 1,197 ms across 24 requests.

### K6 check

The data supports a **per-call execution check**, not a channel leaderboard. Whether a call is tradable depends on the specific token's pool depth ($1.2k to $22.0k), the user's ticket size ($100 vs $1,000), and fast post-call price drift (e.g., `$INU` moved +65.5% in 60 seconds while `$RUNEBELL` fell -7.0%). All measurements look strictly forward from `T`, keeping the scope distinct from Priced In (backward-looking) and Unlock Radar (token unlocks).

## 5. Verdict

**NO-GO** (per Section 1 predeclared rules: **K2 failed** at 42.5% coverage vs the ≥ 70% requirement).

The execution effect itself is real and large on calls that stay liquid (K3 passed at 76.5% material; K4 passed at 17.6% flipped; median return fell from -35.7% to -69.7%). However, 40% of tested calls had zero trades in the exact 1-minute candle at `T + 60 min`, and another 12.5% had no trades within 10 minutes on their top CoinGecko pool. Under Section 1, kill criteria are not relaxed after seeing data, so this fails K2 and stops at **NO-GO**. If Selim later wants to revisit it, the data problem to solve first is handling illiquid/empty-minute exits (e.g., carry-forward last trade price or live quote checks before entry rather than a strict 1-minute candle at `T + 60 min`).

---

## 6. Internal audit and independent review

### Internal audit (read-only over cached run outputs)
- **Why K2 failed (`17 / 40 = 42.5%`):**
  - **16 / 40 (`no_exit_candle_at_T_plus_60m`):** `fetch_exit_price` (`research/scripts/telegram-follow-the-call.py:205-222`) queried `ohlcv/minute` with CoinGecko's default `include_empty_intervals=false` and required an exact timestamp match at `((T + 3600) // 60) * 60`. All 16 missed calls have earlier cached closes (`-60 s` to `-3000 s`; two also had `+60 s`). Carrying forward the prior cached close yields `33 / 40 (82.5%)` in diagnostic sensitivity, but violates Section 1's exact `T + 60 min` rule and introduces prices up to 50 minutes stale, so **K2 remains FAIL**.
  - **5 / 40 (`no_trade_within_10m`):** Four of the five top-reserve pools were created after the 10-minute entry window (`$AC` failed at `06:10` UTC on `spacemancallzsolana` and later became assessable at `06:46` UTC on `pumpfunearlytrending` on the same `E8FEUm...pump` mint); the fifth (`$SHIBE`) already existed.
  - **2 / 40:** Transient CoinGecko `URLError` failures over WARP.
- **Delay vs. current post-crash reserve bias (17 assessable calls):**
  - **Delay alone (`d = 60 s`, zero size cost):** **7 / 17 (41.2%)** material (`4` worse, `3` better due to negative 60s drift) and **0 / 17 (0.0%)** flipped from `R0 > 0` to `Rd,s <= 0`.
  - **Live Jupiter `$1,000` buy quote (`priceImpactPct`) applied symmetrically as a sensitivity check:** **2 / 17 (11.8%)** flipped (below K4's 15% bar; `$INU` stayed positive at `+20.7%`).
  - **Baseline bias:** **11 / 17 (64.7%)** assessable calls were already negative at `T = 0` before any delay or modeled slippage (`median R0 = -35.7%`). K4's `3 / 17 (17.6%)` pass relied on applying current post-crash reserves (`$1.2k–$22.0k`, `$2.3k–$4.1k` on the three flips) through linear `cost_s = s / (R / 2)`.

### Independent review (read-only)
- **Verdict:** **Agree with NO-GO.** Predeclared K2 is `17 / 40 (42.5%) < 70%` and thresholds must not be relaxed after inspecting results.
- **Reconciliation & script checks:**
  - Confirmed all 40 JSON calls reconcile with `research/data/telegram-calls.csv` (`11/25` `spacemancallzsolana`, `6/15` `pumpfunearlytrending`), and confirmed K3 (`13/17 = 76.5%`) and K4 (`3/17 = 17.6%`).
  - Independently verified K1 via `67` distinct Solana calls in cached `pumpfunearlytrending` HTML (noting `summarize()` checks `total >= 30` across combined CSV rows and hard-codes the `52`-call `spacemancallzsolana` text).
  - Noted K5 (`161` final-run credits, `222` distinct cached CoinGecko responses) leaves whole-session total spend unverified because identical cache keys overwrite across runs.
  - Identified minor script deviations from Section 1 (`select_best_pool` inspects only page 1; `trades/range` returns newest-first so timestamp-only sorting can pick a later block within the same second, e.g., `$PINU` `P0` = `0.0000454323` vs `0.0000438820` in the earliest cached block; bounded sub-window queries can skip the true first delayed trade when a narrow slice is empty; undeclared zero-proceeds clamp `max(0, 1 - cost_s)` affects five `$1,000` calls). None of these alter the K3/K4 counts (`13/17` and `3/17`).
- **Differentiation on a live-only pasted-call alternative:** Confirmed a live-only pre-trade check on a pasted Telegram call **fails differentiation as scoped** against `Soundings` (live quote sizing), `Tidepool` (exit-capacity checks), and `TailGuard` (generic token-risk warnings), while `SolGuard`'s exact scope was not verified locally.

### Recommendation
- Keep **NO-GO** and pause the Trading track unless Selim explicitly decides to pursue a distinct, verified mechanism. Do not pivot to a generic live pre-trade call checker without new mechanism-level differentiation.
