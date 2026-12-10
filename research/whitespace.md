# Long Tail Hackathon — Whitespace & Collision Analysis

> Based on [projects.csv](data/projects.csv) and public sources on 10 Dec 2026. Colosseum Copilot was unavailable.
> The [official count endpoint](https://superteam.fun/api/listings/f5f5e52f-3f2d-4d9e-b834-b488ea753750/submission-count/) returned 277 at 08:58 TR. The unauthenticated roster read returned HTTP 401. Current-event project identities below come from public leads and their official submission status is unverified.

---

## 1. Dataset summary

| Metric | Count |
| --- | ---: |
| CSV rows | 128 |
| Mechanism topics | 32 |
| Organizer-confirmed awards | 50 |
| Faculty-reported award | 1 |
| Long Tail off-platform leads | 18 |
| Sponsor or public references | 6 |
| Direct project or bounty pages without confirmed awards | 2 |
| Other rows pending verification | 51 |

The winner column counts organizer-confirmed awards. Rows retained from broad Arena, Devpost, DoraHacks, and Dev3pack searches with generic or ambiguous attribution carry a verification flag. Their descriptions are leads and their claimed placements were removed. A source count describes this sample only.

---

## 2. Official Builder Kit Recipes (Do Not Reskin)

| Recipe | Target Track | Core Mechanism | Collision Risk |
|---|---|---|---|
| **Wallet interface (Builder Kit)** | Consumer Apps | Solana/EVM wallet viewer using CoinGecko balances, PnL, token safety badges (GT Score, mint/freeze, top 10 holders), xStocks/RWA flags | **High** for generic portfolio/PnL viewers |
| **24/7 market agent (Builder Kit)** | AI Agents | LLM tool-use agent linking CoinGecko news, insights, trending, gainers/losers to wallet holdings via `related_coin_ids` | **High** for daily market recap / news bots |
| **Screener with a decision log (Builder Kit)** | Trading & Financial Markets | Dual-lane Solana screener (xStocks + megafilter pools) scoring safety, smart-money `top_traders`/wallet PnL, momentum, liquidity into Buy/Watch/Avoid logs | **Very High** — official Trading track reference recipe |
| **Tokenized stocks on Solana (Builder Kit)** | Analytics, Data & Media | RWA analytics comparing tokenized gold/equities/money vs global benchmarks, `/rwas/{id}` issuer comparison, NYSE off-hours moves | **High** for static RWA/xStocks dashboards |

---

## 3. Topic coverage


Crowded means at least five sample rows or three off-platform Long Tail leads. Some means one to four rows. Open means zero rows under the stated mechanism. Mechanism-level examples may be absent within a crowded broad topic. Counts include unverified leads, so check the source and status columns before using a claim.

| Topic | Sample rows | Organizer-confirmed awards | Long Tail leads | Coverage | Builder Kit | Nearby mechanisms |
| --- | ---: | ---: | ---: | --- | --- | --- |
| Autonomous Trading & Copy Bots | 7 | 1 | 0 | Crowded | None | Telegram copy-trade bots, automated DCA/sniper bots, basic wallet-mirroring execution |
| Gamified & Paper Trading Arenas | 7 | 4 | 0 | Crowded | None | PvP paper-trading leaderboards, simulated perp/ETF games, social trading tournaments |
| Batch Auctions & Orderbook DEXs | 6 | 4 | 0 | Crowded | None | Custom CLOBs, batch-auction matching engines, aggregator routing without analytics |
| On-Chain Asset Management & Agent Vaults | 6 | 2 | 0 | Crowded | None | Multi-strategy vaults, tokenized agent funds, automated rebalancing vault wrappers |
| Sports & Event Prediction Markets | 6 | 2 | 0 | Crowded | None | Binary sportsbooks, P2P event betting, Polymarket/Kalshi-style outcome pools |
| Synthetic & Perp DEX Infrastructure | 6 | 2 | 0 | Crowded | None | Perpetual futures DEXs, synthetic asset engines, vAMM/orderbook perp protocols |
| Token & Transaction Risk Sentinels | 6 | 0 | 4 | Crowded | None | MCP due-diligence agents, Token-2022/mint/freeze rug scanners, pre-sign tx simulators (`TailGuard`, `GeckoShield`, `Long-Tail Due-Diligence Agent`, `TailPulse AI`) |
| Yield Derivatives & Fixed-Rate Markets | 6 | 6 | 0 | Crowded | None | PT/YT yield tokenization, fixed-rate lending, interest-rate swap markets |
| Continuous & Precision Prediction Markets | 5 | 3 | 0 | Crowded | None | Continuous curve/range prediction markets, leveraged outcome markets |
| LP Planning & Automated Liquidity | 5 | 1 | 1 | Crowded | None | Same-pair CLMM/DLMM fee vs. IL planners, automated range rebalancers, swap slippage guards (`MetEngine`, `Arcanum LP Desk`) |
| MEV-Resistant & Private Execution | 5 | 5 | 0 | Crowded | None | zkAMM darkpools, intent-based anti-MEV aggregators, shielded swap privacy |
| Tokenized Stocks, RWA & Alternative Assets | 5 | 2 | 0 | Crowded | **Tokenized stocks on Solana** | Static xStocks vs. NYSE/benchmark trackers, RWA issuer tables, off-hours spread charts |
| AI Market Brief & Signal Agents | 4 | 0 | 2 | Some | **24/7 market agent** | Daily X/Telegram market recaps, LLM news-to-holdings briefs, multi-tool research bots (`SolAgent`, `Solana Market Recap Generator`) |
| Execution Slippage & Exit-Risk Tools | 7 | 0 | 6 | Crowded | None | Static balance-based exit ladders, generic Jupiter exit slippage checks, CLMM stress tests (`Coingecko Longtail Agent`, `TailRisk Terminal`, `Tidepool`, `StalkChain` guide) |
| Launchpad Lifecycle & Fair-Launch Mechanisms | 4 | 1 | 1 | Some | None | Pump.fun/launchpad graduation trackers, bonding-curve migration analytics, fair-launch mining |
| Payments, Credit & Consumer Fintech | 4 | 1 | 0 | Some | None | Split-bill consumer apps, BNPL credit rails, escrow checkout flows |
| Social Trading, Alpha & Memecoin Discovery | 4 | 4 | 0 | Some | None | Alpha caller reputation scores, mobile swipe-to-trade memecoin feeds, group trading |
| Conversational AI Trading Assistants | 3 | 1 | 0 | Some | None | Natural-language swap/portfolio chat interfaces |
| MEV & Arbitrage Execution Engines | 3 | 0 | 0 | Some | None | Cross-DEX atomic arb bots, Jito bundle searchers, RPC latency optimizers |
| Narrative & Sentiment Intelligence | 3 | 1 | 1 | Some | None | Narrative momentum scoring (GitHub + on-chain + CoinGecko), social sentiment polls |
| On-Chain FX & Cross-Border Swaps | 3 | 2 | 0 | Some | None | Stablecoin-to-FX AMMs, cross-border remittance rails, FX perps |
| Token & RWA Screener + Decision Logs | 3 | 0 | 1 | Some | **Screener with a decision log** | Megafilter pool scoring, Buy/Watch/Avoid decision logs, multi-factor token risk scanners |
| Yield Intelligence & Vault Routers | 3 | 2 | 0 | Some | None | Cross-protocol APY comparison, automated yield routing |
| Agentic Prediction Market Tools | 2 | 0 | 0 | Some | None | AI agents placing bets or surfacing prediction market mispricings |
| Attention & SocialFi Markets | 2 | 2 | 0 | Some | None | Tweet/attention trading markets, creator mindshare bonding curves |
| Delta-Neutral & Hedge-Backed Yield | 2 | 2 | 0 | Some | None | Funding-rate-hedged stablecoins, tokenized JLP delta-neutral vaults |
| Funding-Rate & Basis Monitors | 2 | 0 | 0 | Some | None | Perp vs. spot basis divergence alerts, cross-venue funding-rate spread monitors |
| Prediction Market Structured Products | 2 | 1 | 0 | Some | None | Hedging bundles and structured payoffs over prediction markets |
| Spot Leverage & Long/Short Primitives | 2 | 1 | 0 | Some | None | Isolated spot margin/shorting for long-tail SPL tokens |
| Wallet Portfolio & PnL Viewers | 2 | 0 | 0 | Some | **Wallet interface** | Token balance dashboards, basic realized/unrealized PnL tables |
| Stablecoin Settlement & Peg Risk | 2 | 0 | 1 | Some | None | Peg monitoring, stable-swap routing, and comparison of trade proceeds by settlement mint. |
| Survivorship-Free Strategy Backtesters | 1 | 0 | 1 | Some | None | Rule-based backtesting (RSI/Donchian/DCA) over dead + live pools with fee/slippage assumptions |

Two narrower mechanisms have no exact match in the reviewed sample. The market-wide status remains unverified.

| Narrow mechanism | Exact matches in CSV | Organizer-confirmed awards | Coverage | Closest public comparison |
| --- | ---: | ---: | --- | --- |
| Same-size sell into two settlement mints, with independent cash-leg marks | 0 | 0 | Open | [Stablecoin pricing reference](https://eco.com/support/en/articles/15453945-stablecoin-pricing-reference-vs-spot-vs-otc-mid) |
| Replay an identified LP removal fraction directly against a trader?s order size | 0 | 0 | Open | [StalkChain stress and exit ladder](https://stalkchain.com/blog/solana-liquidity-removal-exit-risk) |

---

## 4. Key Sourced Leads & Collision Boundaries

1. **`Tidepool: The Exit Ledger`** ([github.com/neuralmint/tidepool](https://github.com/neuralmint/tidepool)) — *Self-reported Long Tail project; official Superteam submission and track unverified.* Implements a static balance-based exit ladder, liquidity coverage ratio, and RPC checks across Solana tokens. **Collision boundary:** Any project whose core output is a generic exit ladder, deepest-pool verdict, or static liquidity coverage score collides directly with Tidepool.
2. **`Arcanum LP Desk`** ([arcanumfleet.com/lpdesk](https://arcanumfleet.com/lpdesk)) — *Entrant status unverified.* Publicly exposes a Solana LP position planner, impermanent loss simulator, 24h OHLCV volatility tracking via CoinGecko, xStocks RWA lane, and swap slippage guard. **Collision boundary:** Standard same-pair LP APY-vs-IL planners and generic slippage guards collide with Arcanum and `MetEngine`.
3. **StalkChain Liquidity Removal & Dominant-Pool Requoting Guide** ([stalkchain.com/blog/solana-liquidity-removal-exit-risk](https://stalkchain.com/blog/solana-liquidity-removal-exit-risk)) — *Published reference guide (non-entrant).* Documents liquidity withdrawal reconstruction, thinner-liquidity stress testing, and excluding the dominant pool to requote on remaining venues. **Collision boundary:** Simply explaining or showing dominant-pool exclusion without calibrated, pool-specific on-chain withdrawal impact or actionable decision changes risks duplicating published StalkChain methodology.

---

Peg Atlas compares hourly relative stablecoin prices. Exit Door models stressed pool exits, Soundings tests size with live quotes, and Fill Truth audits wallet executions. The four projects are public Long Tail leads. Their official submission status is unverified. [Peg Atlas](https://github.com/asueramor-jpg/peg-atlas-long-tail) ? [Exit Door](https://github.com/qmg1314/exit-door-liquidity-lab) ? [Soundings](https://github.com/hhddyhiid/soundings) ? [Fill Truth](https://github.com/Story91/fill-truth)

## 5. What the sample rules out

- Generic screeners, wallet risk sentinels, and asset briefings have direct reference recipes or off-platform leads. [Builder Kit](https://faint-thicket-5vqq.here.now/index.html)
- Funding-rate monitors and survivorship-aware backtesters are explicit sponsor prompts. CoinGlass already tracks funding and TailBack demonstrates the backtester mechanism. [Track listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) ? [CoinGlass](https://www.coinglass.com/FundingRate) ? [TailBack](https://www.youtube.com/watch?v=yDmX4PVxtLA)
- A stand-alone settlement comparison remains a candidate. The existing pricing and depeg products set a boundary around the proposed same-sale valuation decision. A trade with an uncertainty band that spans the proceeds difference has no reliable winner. [Stablecoin pricing reference](https://eco.com/support/en/articles/15453945-stablecoin-pricing-reference-vs-spot-vs-otc-mid)
- A basic LP fee planner, static exit ladder, or dominant-pool requote has close precedents. A withdrawal replay would need to show how the observed event changes order size. [Arcanum](https://arcanumfleet.com/lpdesk) ? [Tidepool](https://github.com/neuralmint/tidepool) ? [StalkChain](https://stalkchain.com/blog/solana-liquidity-removal-exit-risk)
