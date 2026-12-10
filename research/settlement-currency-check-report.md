# Settlement Currency Check

**Decision.** Pause the Trading track for insufficient data. The predeclared run completed with **0 eligible out of 56 scheduled windows at each of 1, 10, and 100 SOL**, and the live quotes lacked a qualifying reference mark. The test does not establish how often the choice is material. [Run results](#network-restored-run-on-10-dec-2026) · [Backup report](liquidity-withdrawal-replay-report.md)

## Problem and stop criteria

A trader closing a Solana position can choose which stablecoin to receive. For the same amount sold, one route may deliver more token units and still be worth less in a common reference currency. The person making that choice needs the route output, the value of the settlement token, and the uncertainty in both. This flow is for existing spot traders and treasury operators free to receive more than one cash mint. [Solana cash-leg guide](https://solana.com/developers/docs/defi/cash-leg) · [Eco reference versus spot](https://eco.com/support/en/articles/15453945-stablecoin-pricing-reference-vs-spot-vs-otc-mid)

On 26 Dec 2025, Cointelegraph reported an Orca USX chart that reached about $0.80 before returning near $0.99. It described a $0.10 print as isolated and attributed the move to secondary-market liquidity. SolanaFloor also reported that fiat redemption was restricted to onboarded institutional partners. This documents a real separation between the token's dollar target and observed secondary-market prices. It does not measure what a particular SOL sale would have received. General stablecoin growth is market context and does not provide the missing frequency. [Cointelegraph](https://cointelegraph.com/news/usx-stabilizes-after-brief-depeg-secondary-market-sell-pressure) · [SolanaFloor](https://solanafloor.com/news/solstice-assures-holders-usx-remains-fully-backed-as-stablecoin-de-pegs-on-secondary) · [Solana roundup](https://solana.com/news/solana-ecosystem-roundup-september-2026)

| Test | Predeclared rule | Result |
| --- | --- | --- |
| Recurrence | USDC and USDT. Sample 56 five-minute windows across the 14 complete UTC days before 10 Dec at 00:00, 06:00, 12:00 and 18:00. Compute separate results for 1, 10 and 100 SOL. | **Insufficient data.** The retry sampled all 56 slots and yielded zero eligible windows at every size. No materiality rate or estimated savings is supported. |
| Materiality | Absolute difference must clear both 1 USDC and 25 bp plus a 0.10 USDC noise allowance, the reference pool fee allowance, and an allowance for the unmatched input amount. Require unanimous bound-adjusted direction across at least three matched trade pairs in the window. | No eligible sample reached the materiality assessment. The threshold remains a research choice. |
| Frequency floor | Require at least 28 eligible windows for a size and material differences in at least 10% of eligible windows across at least three separate days. Otherwise fail at adequate coverage or return inconclusive. A thin alternative can be a second run with its results reported separately. | **Inconclusive at all three sizes.** The 28-window minimum was unmet. |
| Decision follow-through | Same-input, concurrent Jupiter quotes. Check the independent mark predates both quote observations, record quote variability and known fees, and reproduce one decision above the threshold observed in the historical comparison. | **No valid marked comparison.** Twelve quotes returned, and the reference query produced zero prints. |

The recurrence screen estimates the frequency of **observed direct-pool differences**, rather than the frequency of executable Jupiter improvements. Treat a passed recurrence screen without a current route check as inconclusive. Drop the idea if useful differences rarely recur at sizes the target user actually trades, if coverage is too thin, if comparable quotes cancel the difference, or if the main signal depends on assuming the alternative is worth one dollar.

## Collision search

Counts are returned GitHub code results or the relevant source pages opened. Search engines did not expose reliable store-wide totals. No reviewed source demonstrated the identical combination of two current Solana sell routes for the same amount, independent contemporaneous marks, and a proceeds comparison with an abstention band.

| Surface | Mechanism search | Returned results and closest material |
| --- | --- | --- |
| GitHub code | `"settlement currency" stablecoin` | 1,189 code results, reported complete. First five returned file paths screened for relevance. Generic naming, payment SDKs and trading docs dominate those five. |
| GitHub code | `"stablecoin" "depeg" "quote" solana` | 2,016 code results, reported complete. First six returned file paths screened for relevance. Among the results are price-aggregation and depeg checks. [Tula price source](https://github.com/hsnice16/tula/blob/b52c1db192fcb3193b41b04e05b22558616c2e13/src/prices/coingecko.ts) · [Pharos checks](https://github.com/TokenBrice/pharos-watch/blob/f0cba72a2928b7fbcbef35872b7b45defddb7eca/worker/src/lib/canary-checks-depeg.ts) |
| GitHub current-event leads | Stablecoin basis, price and cash leg | One nearest same-event product opened, Peg Atlas. Its hourly relative USDC/USDT measure is market analysis. It explicitly distinguishes these prints from executable quotes. [Peg Atlas](https://github.com/asueramor-jpg/peg-atlas-long-tail) |
| Colosseum Arena | Stablecoin foreign exchange, settlement rails, quote comparison | Two close products opened or inspected, Dropset and Stable. Dropset is an onchain FX platform. Stable provides cross-chain stablecoin settlement infrastructure. [Dropset](https://colosseum.com/arena/projects/dropset) · [Stable](https://colosseum.com/arena/projects/stable) |
| Superteam Earn | Long Tail stablecoin depeg, cash-leg quote | The public Trading listing and the authored project leads were visible. Zero direct submissions were inspectable via the unauthenticated roster in Phase 2. [Trading listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) · [Research sample](whitespace.md) |
| Product Hunt | Stablecoin swap, compare quote, peg monitor | Three closely related listings surfaced for Sendr, SODAX and n.exchange. They cover acquisition, routing or settlement, respectively. A same-sale independent cash-leg valuation was not verified. [Sendr](https://www.producthunt.com/products/urbned-2?launch=sendr-3) · [SODAX](https://www.producthunt.com/products/sodax?launch=sodax-sdk) · [n.exchange](https://www.producthunt.com/products/n-exchange?launch=n-exchange) |
| Chrome Web Store | Stablecoin depeg swap quote, Solana stablecoin comparison | Two adjacent listings inspected from search results, Detect Sol and DEXScope. Matching functionality not verified. [Detect Sol](https://chromewebstore.google.com/detail/detect-sol/dlgpdlopgmgempafancnifocahcnnlbg) · [DEXScope](https://chromewebstore.google.com/detail/dexscope/aelhnlejljhghifofpomdfobopfiihcp) |
| iOS and Android stores | Jupiter Mobile stablecoin swap quote | Two listings inspected, both for Jupiter Mobile. These establish mobile swap availability. The independently marked comparison is not described in the reviewed material. [iOS](https://apps.apple.com/bz/app/jupiter-mobile-solana-wallet/id6484069059) · [Android](https://play.google.com/store/apps/details?id=ag.jup.jupiter.android) |

Repeat GitHub searches with `gh api "search/code?q=<URL-encoded query>&per_page=6" --jq '{total_count,incomplete_results,items:[.items[]|{html_url}]}'`.

The closest commercial technologies are KyberSwap's swap-derived onchain prices, Eco's separation of reference and execution prices, Sumo's live treasury swaps and Sato's multi-venue comparison. The product gap is an actionable comparison across **output mints** under the same source order, where both output values carry independent evidence and quote uncertainty. A peg dashboard or route picker alone would duplicate reviewed work. [KyberSwap](https://github.com/KyberNetwork/kyberswap-documentation/blob/main/developer-guide/start-here/foundational-solutions/token-settlement-price.md) · [Eco](https://eco.com/support/en/articles/15453945-stablecoin-pricing-reference-vs-spot-vs-otc-mid) · [Sumo](https://docs.sumo.trade/treasury/stable-swap) · [Sato](https://satohub.ai/docs/sato-swap)

## Feasibility

### Initial probes before WARP

```powershell
curl.exe -s -m 10 https://api.coingecko.com/api/v3/ping
# Observed: no response body, exit 35. Do not run the next line until the ping succeeds.
python research/scripts/settlement-feasibility.py --end-date 2026-12-10
```

**At the initial checkpoint, CoinGecko feasibility was not run because the network was blocked.** The ping exited 35. The network-restored results appear below. AST parsing, CLI help, and offline in-memory checks of material difference, equal proceeds, wrong size, missing marks and mismatched assets passed. Fixture values were only for testing control flow.

The script is designed to load the key privately from the process environment or repository `.env`. It reads direct SOL/USDC and SOL/other-stablecoin pools and a third, separate stablecoin reference pool. It uses `GET /onchain/networks/solana/tokens/{mint}/pools` or `/pools/{address}`, then `GET /onchain/networks/solana/pools/{address}/trades/range` with pagination. Repeated or capped partial pages are not treated as complete market observations. [Pool discovery](https://docs.coingecko.com/reference/top-pools-contract-address) · [Time-range trades](https://docs.coingecko.com/reference/pool-trades-contract-address-range)

Within each window it pairs non-reused transaction signatures, the same direction, sizes within 5% of the requested SOL size and 0.5% of each other, and timestamps within 30 seconds. For the prior 120 seconds, it values the alternative token using at least three reference-pool prints in USDC. It compares actual proceeds, displays both observed sizes, and charges the unmatched input at the higher observed unit value in the threshold. It uses the recent reference print range as an observed band and adds one documented pool fee as a buffer. The band does not bound price impact or guarantee independent economic liquidity. Actual pool output already reflects the swap's observed amounts. Wallet-specific network fees and size nonlinearities are not directly measured. A sub-30-second historical comparison still cannot establish simultaneity or a guaranteed order improvement. The output denominates comparisons in **USDC-equivalent**, not USD. It never applies the stale USX print to a current execution quote. The completed run yielded no eligible windows. Indexing coverage for the specific missing observations was not isolated by the script. [Time-range trades](https://docs.coingecko.com/reference/pool-trades-contract-address-range)

A default run schedules 56 × three endpoint reads plus three pool-discovery reads and one reference-fee read, or 172 successful calls if each retrieves a single page. At two trade pages per pool per window the upper bound is 340 successful calls. Partial paging can yield fewer successful reads and fewer eligible windows. The script records requests, statuses, estimated credits from HTTP 200 responses and latency. This is a research batch, not the intended cost per user refresh. A planned live single-screen flow would budget three cached or fresh CoinGecko pool/trade reads per refresh at most after configuration. Verify usage and the policy with an authenticated measurement once available. [CoinGecko credits](https://docs.coingecko.com/docs/common-errors-rate-limit) · [Track-listed limits](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)

### Initial Solana and Jupiter probes before WARP

- `curl.exe -sS -m 10 -w "HTTP %{http_code} %{time_total}s" "https://api.jup.ag/swap/v2/order?inputMint=<WSOL>&outputMint=<USDC-or-USDT>&amount=<lamports>"`. Ran both output mints at 1, 10 and 100 SOL, no taker. All six attempts returned HTTP 000 and curl 35. Elapsed range 0.05 to 0.30 seconds rounded. Quote coverage, output sizes, fees, and free-tier authentication are unverified. [Jupiter order API](https://developers.jup.ag/docs/api-reference/swap/order)
- `getAccountInfo` with `encoding=jsonParsed` against `https://api.mainnet-beta.solana.com` for WSOL, USDC and USDT returned three transport failures before JSON. One direct POST against `https://api.mainnet.solana.com` for USDC timed out after 10.002 seconds (curl 28, HTTP 000). Mint verification from this machine remains unverified. [Solana RPC](https://solana.com/developers/docs/rpc/http/getaccountinfo)
- Test the chain read at the normal entry point of the product with a public mint address and verified decimals. Do not send or sign transactions for a quote. Before displaying net proceeds, fetch the two quotes concurrently and account for route fees, known network costs, token account costs where applicable, and their timestamps. Suppress any winner when evidence overlaps or is stale. [Jupiter order API](https://developers.jup.ag/docs/api-reference/swap/order)

## Network-restored run on 10 Dec 2026

Selim enabled WARP. The prescribed public CoinGecko ping returned `{"gecko_says":"(V3) To the Moon!"}`. The first unmodified script invocation stopped after two successful requests because the first pool-discovery page did not contain the direct SOL/USDT pair. The script explicitly supports verified pool overrides. I fixed pool choice before looking at historical trade outcomes, keeping the date, hours, sizes, and thresholds. The two highest-reserve discovered USDC/USDT pools omitted the documented fee field, and the first override attempt stopped after four successful requests. The highest-reserve discovered reference pool with a valid fee field reported 0.01%. Discovery used the top-pools endpoint and `/onchain/search/pools` in addition to metadata reads. [Pool search](https://docs.coingecko.com/reference/search-pools) · [Pool metadata](https://docs.coingecko.com/reference/pool-address)

```powershell
python research/scripts/settlement-feasibility.py --end-date 2026-12-10 --sol-usdc-pool Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE --sol-alternative-pool 7XawhbbxtsRcQA8KTkHT9f9nc6d69UwqCDh6U5EEbEmX --reference-pool BZtgQEyS6eXUXicYPHecYQ7PybqodXQMvkjUbP4R8mUU
```

The first fixed-pool run made 66 requests. It received 65 HTTP 200 responses before a timeout on the SOL/USDT trade-range endpoint. The script aborted without returning partial window counts. It recorded 65 estimated REST credits and a median of 2,123 ms and p95 of 7,770 ms, both **measured via WARP**. One retry used the identical invocation.

### Completed historical retry

The retry used the same script and pool addresses. It completed over 26 Nov inclusive to 10 Dec exclusive in UTC. Eight windows reached the execution pagination cap. The other 48 windows yielded no eligible comparison at any tested size. The script does not break those 48 down by size match, time match, or reference availability.

| Size | Scheduled windows | Eligible | Ineligible | Material windows | Material days | Screen |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 SOL | 56 | 0 | 56 | 0 | 0 | Inconclusive |
| 10 SOL | 56 | 0 | 56 | 0 | 0 | Inconclusive |
| 100 SOL | 56 | 0 | 56 | 0 | 0 | Inconclusive |

Material counts are zero because no comparisons qualified. No recurrence rate can be computed with a zero eligible denominator. The retry made 192 successful CoinGecko requests for 192 estimated REST credits. Median latency was 878.5 ms and p95 was 3,738 ms, both **measured via WARP**. The full run including discovery, rejected setups, the timed-out attempt, and the live reference check recorded 281 HTTP 200 Pro responses for **281 estimated REST credits**. There is no before/after quota meter delta for this run. The public ping is outside the Pro tally. [CoinGecko limits and credits](https://docs.coingecko.com/docs/errors-and-rate-limits)

### Same-input live decision

Solana mainnet `getMultipleAccounts` returned slot 479706473 and decimals of 9, 6, and 6 for WSOL, USDC, and USDT. RPC latency **measured via WARP** was 2,815 ms. Jupiter Swap V2 returned HTTP 200 for all 12 quote requests in six pairs. Each pair was dispatched concurrently, with identical WSOL input amounts and no taker, between 06:57:55 and 06:58:13 UTC. Jupiter quote latency **measured via WARP** was 860–5,328 ms, with a median of 1,974 ms rounded. Each response reported a 2 bp fee in WSOL and zero signature, priority, and rent lamports in quote-only mode. That mode did not establish actual wallet-specific transaction costs. [Jupiter order API](https://developers.jup.ag/docs/api-reference/swap/order) · [Solana RPC](https://solana.com/developers/docs/rpc/http/getmultipleaccounts)

| Input | USDC output, first / second | USDT output, first / second |
| ---: | ---: | ---: |
| 1 SOL | 60.846266 / 60.846266 | 60.874939 / 60.874940 |
| 10 SOL | 608.361268 / 608.371974 | 608.662411 / 608.671651 |
| 100 SOL | 6,083.888645 / 6,083.811143 | 6,086.807460 / 6,086.729861 |

The reference pool trade-range request returned HTTP 200 and zero prints for the required 120 seconds before 06:57:53 UTC. The request used one estimated credit and took 1,980 ms **measured via WARP**. No pair had the three-print reference mark. The table therefore shows token units. No common-unit proceeds difference or winner was established. No trade was submitted. [Time-range trades](https://docs.coingecko.com/reference/pool-trades-contract-address-range)

## Independent review

The independent review agreed with holding the main and rejecting the original backup. It flagged sparse fixed windows, unmeasured mark impact and non-independent liquidity across pools, correlated observations, arbitrary materiality assumptions, and the projection of a near-sized execution onto a different size. The revised script reports actual amounts, tightens the size match, includes a documented reference-pool fee buffer and discloses an unmatched-size allowance. The remaining sampling and economic-liquidity limitations keep the historical test a screen. Its 50% coverage rule is 28 windows for this predeclared 56-window run. It is not a significance test. [Pool data and fee metadata](https://docs.coingecko.com/reference/pool-address)

The review also flagged the limited collision sample and speculative judging scores. The scores below are planning estimates with no measured win probability. The collision findings apply to sources surfaced and inspected. Direct transport remains blocked. No proxy was used, and live secret loading remains untested.

## Three-minute demo if the test passes

| Time | Scene |
| --- | --- |
| 0:00–0:25 | A holder enters one SOL sell amount and asks which of two stablecoins to receive. |
| 0:25–1:05 | Show two timestamped quotes and raw units. Reveal Solana mints, quote status and route source. |
| 1:05–1:45 | Open the independent reference prints. Show separate observed rates, mark timing, the common unit and decision uncertainty. |
| 1:45–2:20 | Show one pre-recorded material comparison drawn from a real supported observation. Toggle to a recorded quiet comparison or an unavailable reference. |
| 2:20–3:00 | Show measured days and eligible windows by size. Link the source receipts and the reproduce command. |

Record a live quote pair and supporting reference trades together before making the video. Make replay show their actual timestamps and identify it as recorded. The 2025 episode can use historical matched trades or a quoted price chart as context. If no material eligible observation can be obtained, the demo cannot establish the proposed value.

## Users and ongoing use

Recruit five operators from Solana treasury communities (Squads and Realms) and five active spot users from Jupiter or Solana trading communities. These are recruiting pools with no consent or adoption claimed. Start with interviews about actual acceptable settlement mints, order sizes, issuer redemption access and what amount would change a decision. Repeat use is most plausible for people who regularly choose among approved cash mints for sales and rebalancing. A future team feature could export marks and receipts to a treasury review. Willingness to pay is unverified. [Squads](https://squads.xyz/) · [Realms](https://realms.today/) · [Jupiter](https://jup.ag/)

## Judging estimate

Scores are internal 1–5 estimates for the proposed demo if built, without published weights or a verified win-rate baseline.

| Criterion | Rating | Reason |
| --- | --- | --- |
| Usefulness | 2 | One relevant incident. Normal-day materiality and repeat use unmeasured. |
| CoinGecko data at work | 4 | Trade prints determine each mark and whether the tool can compare proceeds. Exact access remains unverified. |
| Execution | 2 | Narrow plan and offline logic checks. No live quote or CoinGecko result. |
| Solana integration | 3 | Real mints, routes and execution observations are central. Runtime RPC access still unverified. |
| Design and demo | 3 | One comprehensible trade decision with replay. A material demo example is missing. |
| Track lens | 3 | Explicit sensitivity and display rules. The final numerical comparison still needs validation. |

Winning chance is unverified given the inaccessible roster and the unrun feasibility test. The best case is a repeatable, independently sourced quote comparison where the mark changes the decision. Largest reasons to lose are rare differences, a circular or fragile mark, and inability to reproduce the demo. [Track criteria](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)
