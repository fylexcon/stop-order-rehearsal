# Long Tail: Trading & Financial Markets — Event & Judging Research

> Verified against live official sources on 2026-12-10 (UTC+3). Items that could not be directly verified via unauthenticated HTTP fetch are explicitly labeled `[Not verified]`.

## 1. Official Event & Track Overview

- **Event:** Long Tail: a CoinGecko API Hackathon on Solana (co-hosted by CoinGecko API / Gecko Labs Pte. Ltd. and Superteam)
- **Official Hackathon Hub:** https://superteam.fun/earn/hackathon/long-tail
- **Official Track Listing:** https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data
- **Official Builder Kit:** https://faint-thicket-5vqq.here.now/index.html
- **Track Reference Recipe (DO NOT reskin):** [Screener with a decision log](https://faint-thicket-5vqq.here.now/recipes/trading-screener/)
- **Listing ID:** `f5f5e52f-3f2d-4d9e-b834-b488ea753750` (status: `OPEN`)
- **Total Event Scope:** 5 tracks, 25 winners total, $125,000+ total prize pool ($31,250 USDC + $90,432 in CoinGecko API plans + 8 Solana Seeker phones):
  1. `long-tail-trading-and-financial-markets-with-coingecko-data` ($27,310 total value)
  2. `long-tail-ai-agents-with-coingecko-data` ($27,310 total value)
  3. `long-tail-analytics-data-and-media-with-coingecko-data` ($27,310 total value)
  4. `long-tail-consumer-apps-with-coingecko-data` ($27,310 total value)
  5. `long-tail-seeker-mobile-apps-with-coingecko-data` ($16,442 total value)

### Displayed submission count

- The official listing displayed 265 at the first check. It displayed 276 after the restart. The listing count endpoint returned 277 at 08:58 TR on 10 Dec 2026. [Official listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) · [Count endpoint](https://superteam.fun/api/listings/f5f5e52f-3f2d-4d9e-b834-b488ea753750/submission-count/)
- Reproduce with the command below. The public count does not verify individual entries. The authenticated submission-list endpoint returned HTTP 401 when called without credentials.

```powershell
curl.exe -fsS 'https://superteam.fun/api/listings/f5f5e52f-3f2d-4d9e-b834-b488ea753750/submission-count/'
```

---

## 2. Verified Key Dates & Deadlines

All timestamps verified from the Superteam Earn listing and hackathon hub `__NEXT_DATA__`:

| Milestone | Date / Timestamp (UTC) | Notes |
|---|---|---|
| Hackathon Start | `2026-12-01T00:00:00.000Z` | Existing projects may enter only with a clearly separate feature built from 1 Dec onwards |
| Listing Published | `2026-12-01T15:17:22.385Z` | Verified in listing JSON |
| Complimentary Analyst Key Claim Deadline | `2026-12-12T23:59:00Z` (12 Dec, 23:59 UTC) | Claim via [access form](https://tally.so/r/4arjxO) (requires Superteam Earn profile) |
| **Submission deadline** | **`2026-12-15T23:59:59.000Z`** | 16 Dec at 02:59:59 TR. Selim targets 15 Dec at 22:00 TR. |
| Winners Announced | `2026-12-22T12:00:00.000Z` | 14-day window after announcement to submit CoinGecko account email for plan activation |
| Complimentary Analyst Key Expiry | `2026-12-31` | 500k calls, 500 RPM, REST + WebSocket (no webhooks by default) |
| Winner API Plan Activation | By `2027-01-15` | 12-month subscription starts on activation date |

---

## 3. Track Scope, Judging Criteria & Track Lens

### Track Mandate ("About this track")
The track accepts Solana tools for finding, sizing, executing, and managing positions. Traders, LPs, and treasuries are the intended users. Crypto and tokenized markets qualify, and working paper trading can demonstrate the flow. [Trading listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)

### Five Core Judging Criteria (Verified from Official Listing)
1. **Usefulness.** Solve a concrete problem for a user who would return.
2. **CoinGecko data.** Make the API data drive the product.
3. **Execution.** Run the complete flow with README setup instructions.
4. **Solana integration.** Use the chain, wallets, payments, programs, Actions, or Blinks meaningfully.
5. **Design and demo.** Make the app legible and demonstrate the mechanism within three minutes. [Trading listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)

### Official Track Lens (Exact Quote)
> **"This track's lens: are the numbers right, and is the risk handled?"**

### Official Track Prompt Ideas (Prompts, Not Requirements)
1. **DEX strategy backtester without survivorship bias:** Real Solana pool history including dead tokens/pools preserved by CoinGecko; fees and slippage assumptions shown next to every result.
2. **LP position planner:** Raydium, Orca, or Meteora pools; estimate fee income vs. impermanent loss from real volume and price history; compare pools for the same pair.
3. **Funding and basis monitor:** Compare perpetual funding rates and open interest with spot across covered venues; alert on divergence.
4. **Execution-quality report:** Compare a wallet's swaps against market price at fill time and total hidden slippage cost.
5. **Tokenized-asset premium tracker:** Track premium/discount of tokenized stocks and RWAs on Solana against a reference price, with alerts.

---

## 4. Prize Breakdown & Terms

Displayed total track value is **$27,310** (combined USDC + 1-year API subscription value; subscriptions are non-cash and non-transferable):

| Place | USDC Cash (via Superteam Earn) | CoinGecko API Plan (1-year) | Displayed Total Value |
|---|---|---|---|
| 1st | $3,000 USDC | Lite plan ($5,988 value) | $8,988 |
| 2nd | $2,000 USDC | Lite plan ($5,988 value) | $7,988 |
| 3rd | $1,250 USDC | Lite plan ($5,988 value) | $7,238 |
| 4th | $0 | Analyst plan ($1,548 value) | $1,548 |
| 5th | $0 | Analyst plan ($1,548 value) | $1,548 |

- **Key terms:** Places can go unawarded if entries do not meet the judging bar. One project can enter only one track; a team may enter multiple tracks with different projects and win once per track. Existing paying CoinGecko customers must create a new CoinGecko account to receive a prize plan.

---

## 5. Official FAQ Highlights (Verified from Track Listing)

- **Mainnet or devnet?** Either. Paper trading is explicitly fine as well.
- **Do I need to show profits?** No. Show how the tool works and the data behind it.
- **What API access is included?** Complimentary Analyst plan key (500k calls, 500 RPM, REST + WebSocket) until 31 Dec 2026 via [Tally access form](https://tally.so/r/4arjxO) (claim by 12 Dec, 23:59 UTC).
- **Webhooks?** Not included by default. Email `support@coingecko.com` with subject `[Hackathon] Webhook access`.
- **Track routing rule:** Native Android app -> Seeker Mobile Apps; main thing is an agent -> AI Agents; tool for trading/managing money (bots included) -> Trading & Financial Markets; people mainly read outputs -> Analytics; people mainly use it to do something -> Consumer.
- **Support channels:** [Builders Telegram group](https://t.me/+uEoXo_kXpe84NjM9), AI assistant at https://docs.coingecko.com/, or `support@coingecko.com`.
- **Hub-level FAQ accordion body text:** `[Not verified]` — the accordion titles on https://superteam.fun/earn/hackathon/long-tail ("Why is it called Long Tail?", "Who can take part?", "What API access do I get?", "Can I enter more than one track?", "Can I submit something I built before?", "Is there starter code?", "Where do I get help?") were verified in SSR HTML, while expanded accordion body strings live in client bundles not extracted; all core eligibility/API/track rules are already fully verified in the track listing above.

---

## 6. Submission Checklist & Disqualification Rules

### Required Superteam Earn Form Fields (Verified from Listing `eligibility` JSON)
1. **Public GitHub repository** (link, required)
2. **Demo video, up to 3 minutes** — YouTube, Loom, or X, viewable by anyone with the link (link, required)
3. **Project name and one-line pitch** (text, required)
4. **What role does CoinGecko API play in your project?** (text, required)
5. **How does your project use Solana?** (text, required)
6. **Team members' X handles** (text, required)
7. **Any feedback on building with CoinGecko API?** (text, optional)

### Required Deliverables ("What to submit")
- [ ] **Live app or demo URL** (if no UI, e.g., bot/agent, link the repo).
- [ ] **Public GitHub repo** with working end-to-end code.
- [ ] **Demo video <= 3 minutes** (YouTube, Loom, or X; public / link-viewable).
- [ ] **README.md** containing:
  - [ ] Setup steps that let a judge run the app from scratch.
  - [ ] `.env.example` committed (zero real keys!).
  - [ ] Short **"How Coingecko API is used"** section.
  - [ ] Short **"How Solana is used"** section.
  - [ ] **2 to 4 screenshots or GIFs**.
  - [ ] *(If existing project)* Explicit section detailing what was built from **1 Dec 2026** onwards.
- [ ] **CoinGecko / GeckoTerminal attribution** wherever data is displayed (see Section 7).
- [ ] Optional extras (docs, pitch deck) placed inside the repo.
- [ ] Optional build-in-public: share progress on X tagging `@coingecko_api` and `@superteam`.

### Automatic Disqualification ("Not considered for prizes")
- Slides, mock-ups, or concept videos without a working build.
- Mentioning CoinGecko without meaningful API usage driving the product.
- Reskinned template, starter, or [Builder Kit recipe](https://faint-thicket-5vqq.here.now/index.html) with little else added.
- **Leaked API keys** (never commit keys; never expose Pro/Analyst key in client-side bundle!).
- **Fabricated results** (mocked/fake PnL, fake backtest fills, or made-up metrics).
- Entering the same project in multiple tracks.
- Regional exclusions per [CoinGecko Excluded Countries List](https://support.coingecko.com/hc/en-us/articles/51759637961881-Excluded-Countries-List).

---

## 7. Mandatory Attribution Checklist

Verified from the official [CoinGecko Attribution Guide](https://brand.coingecko.com/resources/attribution-guide):

### Crypto Price & Market Data (CoinGecko)
- **Approved text attribution** (place visibly near rendered data):
  - `"Data provided by Coingecko"`
  - `"Price data by Coingecko"`
  - `"Source: Coingecko"`
  - `"Powered by Coingecko API"`
- **Logo attribution:** Download official SVG/PNG from the CoinGecko Brand Kit (do NOT copy reference sample images), pair manually with `"Data powered by"` or `"Price data provided by"` in a clean sans-serif font (e.g., Inter), and hyperlink the logo to `https://www.coingecko.com` or `https://www.coingecko.com/en/api`.

### On-chain / DEX Pool Data (GeckoTerminal / CoinGecko Onchain API)
- **Approved text attribution:**
  - `"On-chain data provided by GeckoTerminal"`
  - `"Powered by GeckoTerminal"`
  - `"Source: GeckoTerminal"`
  - `"Powered by Coingecko API"`
- **Logo attribution:** Official GeckoTerminal logo from Brand Kit paired with `"On-chain data powered by"` or `"On-chain data provided by"`, hyperlinked to `https://www.geckoterminal.com` or `https://www.coingecko.com/en/api`.
