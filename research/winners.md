# Long Tail: Trading & Financial Markets — Hackathon Winners & Winning Mechanisms Research

> Verified against primary hackathon announcements (Colosseum official blog, Solana Foundation, SendAI / SolanaFloor, Superteam Earn, Dev3pack / university press records) on 2026-12-10 (UTC+3). Unverified details are explicitly labeled `[Not verified]`.

---

## 1. CoinGecko & Superteam Primary Sources

- **Active Event (Long Tail: CoinGecko API Hackathon on Solana):**
  - Primary hub: `https://superteam.fun/earn/hackathon/long-tail`
  - Track listing: `https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data`
  - Status: Build window `2026-12-01` to `2026-12-15T23:59:59Z`; winners scheduled for announcement `2026-12-22T12:00:00Z` (no official winners yet).
- **Early Public Community Demos Observed (Competitive Signal):**
  - Public demos include TailBack and the Solana Token Due-Diligence Agent. Official submission status is unverified. [TailBack](https://www.youtube.com/watch?v=yDmX4PVxtLA) ? [Due-Diligence Agent](https://www.youtube.com/watch?v=Dt82nxSfzAs)

- **Prior Co-Hosted CoinGecko × Superteam Solana Hackathon Winner Lists:** `[Not verified]` — no earlier standalone CoinGecko × Superteam Solana hackathon winner archive was found; Long Tail is the flagship co-hosted series.

- **CoinGecko MCP Hackathon 2025.** The organizer selected Crypto Trading Simulator as Most Useful and GeckoPilot as Community Love. The simulator combined market data with virtual fills, portfolio tracking, and a buy-versus-DCA what-if calculation. Its decision flow is a close collision for basic paper trading. [Organizer results](https://www.coingecko.com/learn/mcp-hackathon-winners-2025)
- **Superteam Earn.** The completed OOBE ? Ace Data Cloud bounty called for autonomous agent workflows with live integration. Its listing shows winners announced. Individual placements were not verified in the public material reviewed. The separate capital-agent bounty asked for chain evidence, including wallet and transaction links. [Completed bounty](https://superteam.fun/earn/listing/autonomous-agent-bounty-oobe-ace-data-cloud) ? [Capital agent bounty](https://superteam.fun/earn/listing/build-an-autonomous-capital-agent-on-solana-and-compete-for-dollar500-in-rewards)

---

## 2. Colosseum Solana Hackathons (Primary Source: `blog.colosseum.com` & `solana.com`)

### A. Renaissance (Spring 2024)

[Organizer results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-renaissance-hackathon/)

- **Grand Champion ($50,000 USDC):** **Ore** — novel proof-of-work digital currency mining directly on Solana.
- **DeFi & Payments Track:**
  - **1st ($30,000):** **Urani** — intent-based swap aggregator protecting users from toxic MEV at the application layer.
  - **2nd:** **GLAM** — decentralized on-chain asset management protocol on Solana.

### B. Radar (Fall 2024)

[Organizer results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-radar-hackathon/)

- **Grand Champion ($50,000 USDC):** **Reflect** (Reflect Money) — delta-neutral synthetic stablecoin (`RDC`) backed by LSTs hedged via perpetual futures to capture funding rates and staking yield without TradFi banking rails.
- **DeFi Track:**
  - **1st:** **Squeeze** ? platform for long and short exposure to tokens.
  - **2nd:** **Blackpool**
  - **3rd:** **Pye**
  - **4th:** **Neutral Trade** — on-chain multi-strategy hedge fund vaults packaging delta-neutral yield and systematic strategies.
  - **5th:** **Watt Protocol** — volatility farming protocol capturing natural market arbitrage yield on Solana.

### C. Breakout (Spring 2025)

[Organizer results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-breakout-hackathon/)

- **Grand Champion ($50,000 USDC):** **TapeDrive** — decentralized storage network rewarding storage providers.
- **DeFi Track:**
  - **1st:** **Vanish** — on-chain privacy solution for Solana DeFi execution.
  - **2nd:** **MetEngine** — platform helping users optimize and manage Solana liquidity provision (LPing).
  - **3rd:** **Encifher** — encrypted privacy layer for DeFi.
  - **4th:** **BananaZone** — gamified trading platform.
  - **5th:** **Paystream** — peer-to-peer DeFi lending protocol.

### D. Cypherpunk (Fall 2025)

[Organizer results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-cypherpunk-hackathon/)

- **Grand Champion ($30,000 USDC):** **Unruggable** — Solana-native hardware wallet and companion app.
- **DeFi Track (Presented by Arcium):**
  - **1st:** **Yumi Finance** — on-chain BNPL protocol covering underwriting through loan origination.
  - **2nd:** **Kormos** — yield generation platform introducing a fractional-reserves primitive.
  - **3rd:** **Rekt** — mobile app for gamified trading.
  - **4th:** **Archer** — trading engine utilizing dual-flow batch auctions (MEV/execution quality focus).
  - **5th:** **Hobba** — payments platform leveraging self-repaying loans.

---

## 3. Dev3pack Global Hackathon

CashDiff won globally according to the team's faculty adviser. The organizer separately reported CashDiff first in T?rkiye. Specific claims about other winners and award categories are not verified here. This project's own brief excludes reusing CashDiff's mechanism. [Organizer event](https://hack.dev3pack.xyz/) ? [Organizer local announcement](https://x.com/dev3pack/status/2128372247337586768) ? [Faculty report](https://tr.linkedin.com/posts/adnan-fatih-kocamaz_dan%C4%B1%C5%9Fmanl%C4%B1%C4%9F%C4%B1n%C4%B1-y%C3%BCr%C3%BCtt%C3%BC%C4%9F%C3%BCm-i%CC%87n%C3%B6n%C3%BC-%C3%BCniversitesi-activity-7533930330958004225-GcsZ)

## 4. Solana AI Hackathon

SolanaFloor reported The Hive won overall with composable DeFi agents. Cleopetra won the DeFi Agents category with liquidity-position management. Project Plutus won Trading Agents with portfolio management and market analysis, and AgentiPy won Agents Infra with a Python interface for Solana actions. [SendAI event](https://hackathon.sendai.fun/) ? [Results coverage](https://solanafloor.com/news/from-ideas-to-impact-meet-the-hackathon-winners-powering-solana-s-ai-revolution)

## 5. Mechanisms demonstrated by the winners

- Urani, Archer, and Vanish each address a specific execution problem using a chain-native mechanism. Their example supports making one execution decision legible in this project's demo. [Renaissance](https://blog.colosseum.com/announcing-the-winners-of-the-solana-renaissance-hackathon/) ? [Cypherpunk](https://blog.colosseum.com/announcing-the-winners-of-the-solana-cypherpunk-hackathon/) ? [Breakout](https://blog.colosseum.com/announcing-the-winners-of-the-solana-breakout-hackathon/)
- MetEngine, Reflect, and Cleopetra package tradeoffs users would otherwise have to model themselves. This project can make valuation uncertainty visible at the cash-leg decision. [Breakout](https://blog.colosseum.com/announcing-the-winners-of-the-solana-breakout-hackathon/) ? [Radar](https://blog.colosseum.com/announcing-the-winners-of-the-solana-radar-hackathon/) ? [Solana AI results coverage](https://solanafloor.com/news/from-ideas-to-impact-meet-the-hackathon-winners-powering-solana-s-ai-revolution)
- Crypto Trading Simulator shows a sponsor precedent for an inspectable market decision in paper mode. Long Tail explicitly allows paper trading and expects a working, reproducible build with a short demo. [CoinGecko winners](https://www.coingecko.com/learn/mcp-hackathon-winners-2025) ? [Trading listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)
