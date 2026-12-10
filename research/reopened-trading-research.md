# Reopened Trading research

**Recommendation.** Keep Settlement Currency Check out of Phase 6. Advance Limit Sell Evidence to the build approval gate as a narrowly scoped replacement. The replacement passed its initial technical and market-evidence check. Demand and cross-venue coverage remain unverified.

## Settlement Currency Check

The earlier [0-of-56 matched-trade result](settlement-currency-check-report.md) remains insufficient evidence. The follow-up asks a different question. Did contemporaneous pool price ranges separate enough to support a mark-adjusted difference without matching transactions?

For 26 Nov through 9 Dec 2026 UTC, the same SOL/USDC, SOL/USDT, and USDT/USDC pools supplied 15-minute OHLCV with pricing in the quote token. I multiplied the SOL/USDT price by the USDT/USDC reference. I joined candles by start time, required positive volume in each series, and used the observed low and high extremes of all three pools. The calculated difference interval was alternative low × reference low − baseline high to alternative high × reference high − baseline low, scaled by the selected SOL amount. The screen used the same 1 USDC or 25 bp floor, whichever was higher, plus 0.10 USDC and the reference fee allowance. There was no unmatched-size allowance because this screen compares equal hypothetical token amounts.

| SOL size | Common windows | Close-only threshold crossings | Threshold-clearing price-range separations |
| ---: | ---: | ---: | ---: |
| 1 | 1,332 | 1 | 0 |
| 10 | 1,332 | 452 | 0 |
| 100 | 1,332 | 493 | 0 |

Coverage was 1,332 of 1,344 intervals. The endpoint returned 1,344, 1,344 and 1,332 positive-volume candles for the three pools. The batch made six HTTP 200 Pro requests, or six estimated credits. Median latency was 1,300.5 ms and p95 was 4,360 ms, **measured via WARP**. The close-only numbers ignore within-window timing and size. This method measures neither executable proceeds nor a bound on all possible opportunities. It finds no time windows with a clear price-range difference and does not repair the missing same-input live reference. [Pool OHLCV documentation](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

Liquidity Withdrawal Replay remains a no-go. The required liquidity events do not document Raydium support and TailProof already demonstrates a close replay on supported pools. [Prior backup report](liquidity-withdrawal-replay-report.md) · [CoinGecko coverage](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address) · [TailProof](https://github.com/jeffrey-graham/tailproof-solana)

## Replacement: Limit Sell Evidence

A trader enters one Solana token, a minimum USDC price, and a size. The tool checks whether historical candles touched that price, then shows the largest recorded same-pool sell at or above the limit and any sells of comparable size. A confirmed Solana transaction links the trader to the underlying event. A fresh, read-only Jupiter quote for the same input size gives today's separate comparison. The trader can decide whether a chart touch is enough evidence for the order size. The tool reports observations without a fill probability or a claim that an unobserved trade was impossible.

The problem is reported by Jupiter users who saw a trigger price reached without a fill. Jupiter distinguishes its trigger from actual execution. These reports establish examples rather than frequency. The one-day probe tests a measurable piece of the problem at specific venues. [Jupiter users](https://www.reddit.com/r/jupiterexchange/comments/1l9xro1) · [Second complaint](https://www.reddit.com/r/solana/comments/1ao8hpa) · [Jupiter Trigger docs](https://developers.jup.ag/docs/trigger)

| Closest comparison | Mechanism boundary |
| --- | --- |
| HideFi and DarkGeneral | Explain why a Jupiter trigger can go unfilled. The reviewed guides do not supply the user-size search over historical direct-pool sell prints. [HideFi](https://hidefi.com/guides/jupiter-limit-order-not-executed/) · [DarkGeneral](https://darkgeneral.com/blog/solana-limit-orders-jupiter-explained) |
| Jup Orderbook | Displays open onchain Jupiter V1 orders and escrowed values. The proposed tool inspects executed AMM trades at a user's chosen floor. [Jup Orderbook](https://juporderbook.com/) |
| Soundings | Uses current Jupiter quote ladders for exit depth. This tool tests evidence behind an earlier price touch, then labels the current quote separately. [Soundings](https://github.com/hhddyhiid/soundings) |
| Swoopr | Models fill probabilities from user-supplied order-book parameters. This proposal ties its result to historical Solana trades and does not estimate probability. [Swoopr](https://www.getswoopr.com/markets/execution/orders-routing-and-fill-quality/limit-order-fill-simulator/) |
| TailProof and Jupiter order datasets | TailProof models strategy outcomes and liquidity-event risk. Datastore catalogs actual Jupiter order history. Neither reviewed source shows the one-pool candle-touch versus same-side, same-size observed print query as the primary flow. [TailProof](https://github.com/jeffrey-graham/tailproof-solana) · [Datastore](https://datastore.sh/analytics/jupiter-orders) |

Sibling check covered both current candidate files and research READMEs. Analytics focuses exchange announcement timing. Agents focuses token unlock recipients, with proposal impact as a backup. Price candles and Solana transaction reads recur in the other research, but the input and decision here are a private planned sell floor and ticket size. No same flow found.

## Real-data verdict

**Technical proof passed.** At least four candle-touch windows across two mints identified a chart touch without a comparable sell. At least one witness transaction and one same-size live quote were verified. Historical generalization is limited by coverage and selection. The scan used only one direct USDC pool per mint, selected by the largest reported reserve among the direct pairs returned by pool search.

The [probe](scripts/limit-sell-evidence.py) scheduled four 30-minute windows per mint at 00:00, 02:00, 04:00 and 06:00 UTC on 10 Dec. Each test floor was 0.5% above the median close of the preceding hour, requiring at least five observed five-minute candles. A comparable sell was an actual mint-to-USDC swap with an effective sale price at or above the floor and input at least equal to 1,000 USDC divided by that floor. Range trades had a two-page cap. A missing candle or errored endpoint was excluded from the decision rather than counted as a gap. [Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [Time-range trades](https://docs.coingecko.com/reference/pool-trades-contract-address-range)

| Mint | Scheduled | Assessable | Chart touches | Touches with no comparable sell | Largest observed at-floor sale in those windows |
| --- | ---: | ---: | ---: | ---: | --- |
| WIF | 4 | 4 | 3 | 3 | 1.233678 USDC |
| BONK | 4 | 0 | 0 | 0 | Insufficient candles |
| MEW | 4 | 0 | 0 | 0 | Candle endpoint HTTP 400 |
| POPCAT | 4 | 4 | 1 | 1 | No observed sale at the floor |
| FARTCOIN | 4 | 0 | 0 | 0 | Insufficient candles |
| Total | 20 | 8 | 4 | 4 | No market-wide inference |

At 00:00 UTC in the WIF pool, the floor was approximately 0.115352 USDC per WIF and the window high was 0.116165. CoinGecko returned 16 trade records, including three sells at the floor or higher and zero of the required size. The largest qualifying-price sell paid 1.233678 USDC. Solana RPC confirmed the successful witness at slot 479598509 and returned the selected pool in the transaction accounts. The first version-0 request failed with Solana RPC -32015, which explicitly requested support for version 1. The corrected read uses that version. A fresh exact-input Jupiter quote for 8,669.097844 WIF returned 1,042.125542 USDC. This is a later route quote and does not establish historical availability in the selected pool. [Solana transaction](https://solscan.io/tx/3dRKV2sMoGHqPCJmR1gm9Jo6bCbRFJhgqrLvQ4QUKJCuVeoyNMXL228NgMhnZuSvH21bpFV79Jsx7or7Tbj3Y5F) · [Solana getTransaction](https://solana.com/developers/docs/rpc/http/gettransaction) · [Jupiter order API](https://developers.jup.ag/docs/api-reference/swap/order)

The historical replacement run made nine CoinGecko requests, with eight HTTP 200 responses and one 400. Estimated credits were eight, excluding discovery. Median 606 ms and p95 1,030 ms were **measured via WARP**. Successful RPC transaction and mint reads took 1,445 and 513 ms. The current Jupiter quote took 640 ms. These latencies were **measured via WARP**.

    python research/scripts/limit-sell-evidence.py

## Conditional implementation

One read-only screen, with a direct pool address, price, and ticket size. Show candle touch, a comparable-trade result or unavailable evidence, the verified transaction, and the optional current Jupiter quote. Cache the dated WIF example with the source calls, timestamp and attribution for a reproducible demo. Use CoinGecko server-side to fetch pool candles and historical directional trades. Solana supplies the actual receipt and mint precision. There is no custody, signing, custom program, backtest engine, or projected order-fill statistic.

The closest useful 3-minute demo is the WIF example, the transaction for the 1.23 USDC sale, then the later same-size Jupiter quote with its timestamp. If live data fails, replay the captured case with the original timestamp and disable the live answer. Product validation would start with limit-order users familiar with Jupiter Trigger and traders in thin markets. Repeat demand has not been measured. Approval to build remains pending.
