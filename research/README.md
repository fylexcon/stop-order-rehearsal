# Trading & Financial Markets decision

**Status 10 Dec 12:50 TR: Limit Sell Evidence is NO-GO as framed.** A recount with a seller-side metric (USD traded at or above the floor) found 2 thin touches of 11 at a $1,000 ticket, not 9 of 11, and 5 of 11 at $5,000. The long-tail case was not assessable. See the correction at the top of [limit-sell-evidence-report.md](limit-sell-evidence-report.md). No idea in this repo has passed a real-data go/no-go.

**Hold Settlement Currency Check at the build decision.** It is the best of the selected two because CoinGecko trade prints determine the value of the settlement assets and the scope fits one read-only flow. Its usefulness depends on a recurring choice with a material effect. That test is **not run: network blocked**. The known 26 Dec 2025 USX episode is insufficient evidence of normal-day demand. [Phase 4 report](settlement-currency-check-report.md)

**Retire Liquidity Withdrawal Replay as the automatic backup.** The original Raydium CPMM design depends on CoinGecko liquidity events. Current documentation lists PumpSwap and Meteora DAMM v2 for Solana. TailProof already uses that supported data for event-backed stress and capacity analysis. Runtime Raydium coverage was not tested. [Backup report](liquidity-withdrawal-replay-report.md) · [CoinGecko docs](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address) · [TailProof](https://github.com/jeffrey-graham/tailproof-solana)

## Verify before confirming the build

1. Run the prescribed CoinGecko ping and the [measurement script](scripts/settlement-feasibility.py) when normal direct access is available. Report scheduled and eligible windows, material windows and days, actual sizes, amounts and costs. Require at least half the 56 windows to be eligible at a relevant size and at least 10% of eligible windows to be material across at least three days.
2. Obtain two contemporaneous Jupiter quotes for the same input size, supported Solana mint reads and a matched set of reference prints. Confirm fees and show a material comparison robust to quote noise. Use USDC-equivalent units without an independently supported dollar anchor. Save the original data with timestamps and permitted attribution.
3. Confirm with Selim before Phase 6. If recurrence fails at adequate coverage, reject the main. If access stays blocked or coverage is inadequate, hold it as inconclusive. In either case choose a new fallback or decide to stop this track. The original backup fails the present coverage and differentiation checks.

## Sibling check

Read Analytics' and AI Agents' current candidate files again before the checkpoint. Neither had a research README. Analytics leads with Priced In and Late Score, and Agents with Claim Check and Call Auditor. Their use of trade data supports headline timing or chat-claim evaluation. None makes a stablecoin output choice for a specific sell. Both previously dropped LP-event watcher ideas that would have shared Withdrawal Replay's data.

- Analytics candidates: `research/idea-candidates.md` in the Analytics project
- AI Agents candidates: `research/idea-candidates.md` in the AI Agents project

[Conditional build plan](build-plan.md) · [Original shortlist and critique](idea-candidates.md)

