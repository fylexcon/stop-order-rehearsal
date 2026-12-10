# Settlement Currency Check build plan

This schedule is conditional on Phase 4 evidence and Selim's approval. The Phase 4 direct transport failures leave both data capture and live comparison pending. Work starts with one approved flow: enter a SOL size, compare two settlement mints and show their reference-valued proceeds with timestamps. [Decision](README.md) · [Feasibility](settlement-currency-check-report.md)

## Scope and repository layout

Use Next.js with TypeScript and server route handlers. One page holds the amount input, settlement comparison, evidence panel and replay toggle. Use an in-process TTL cache for request coalescing and a committed, attributable snapshot for replay, subject to applicable data terms. A free personal Vercel deployment is the initial target if the deployment account and use qualify for Hobby. The workflow reads quote and mint state and requires no wallet signing. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) · [Jupiter order API](https://developers.jup.ag/docs/api-reference/swap/order)

| Path | Purpose |
| --- | --- |
| `app/page.tsx` | Size input, same-size quote results, evidence and replay controls. |
| `app/api/compare/route.ts` | Validates input and returns timestamped live, stale or unavailable evidence from server-side reads. |
| `lib/compare.ts` | Unit conversions, proceeds, spread and abstention logic. |
| `lib/providers/` | CoinGecko pool trades, Jupiter quotes and Solana mint RPC. |
| `data/demo/` | Timestamped real reference and quote inputs with attribution and fixture provenance. |
| `test/compare.test.ts` | Gates for decimals, fees, staleness, weak marks and quoted asset identity. |
| `.env.example` / `README.md` | Server configuration and end-to-end local setup. |

Use `COINGECKO_API_KEY`, `JUPITER_API_KEY` if the verified free-tier route requires it, and `SOLANA_RPC_URL`. The CoinGecko credential stays in the backend environment. Skip a stored user profile, custom program, order submission and database for this scope. Values shared to the client contain source labels and evidence, not authorization headers. [CoinGecko auth](https://docs.coingecko.com/reference/authentication) · [Solana RPC](https://solana.com/developers/docs/rpc/http/getaccountinfo)

## Release schedule in Türkiye time

| Target | Deliverable | Acceptance and verification |
| --- | --- | --- |
| **11 Dec 13:00** | Research decision | Normal direct connectivity verified, sample meets the Phase 4 decision rule, same-size Jupiter pair and RPC mint read captured, Selim confirms. If any is pending, keep the build on hold and give the specific evidence gap. `python research/scripts/settlement-feasibility.py --end-date 2026-12-10`. |
| **13 Dec 10:00–16:00** | First milestone: dated replay and hosted demo | Commit initial app shell, comparison model, labeled real replay and README setup. `npm ci`, `npm test`, `npm run build`. A deployed link opens and produces the same proceeds as the checked replay. |
| **13 Dec 16:00–14 Dec 12:00** | Second milestone: live comparison | Commit two concurrent quotes, verified decimals, source ages, known fees and reference marks. Stale or insufficient data prevents a recommendation. Simulate provider failures and confirm the labeled replay remains usable. `npm test`, `npm run build`. |
| **14 Dec 12:00–17:00** | Final build milestone and feature freeze | Commit responsive UI, attribution and accessibility pass. Validate one observed comparison and one insufficient-evidence state on the deployment. Review client assets and Git status for secrets. `npm run lint`, `npm test`, `npm run build`. Freeze at 17:00. |
| **14 Dec 17:00–15 Dec 12:00** | Submission draft and video | Record the English demo and export two to four images or GIFs. Prepare the Superteam text, judge questions and all README links. |
| **15 Dec 12:00–20:00** | Release check | Fresh public clone, `npm ci`, `npm test`, `npm run build`, `npm run dev`, complete the comparison with the README and visit the hosted demo. Verify the video from a signed-out session. |
| **15 Dec 22:00** | Selim's submission target | Final live link, public repository, viewable video, README, screenshots and attribution ready for the submission step. [Track listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) |

Cuts in order are a third settlement mint, an interactive historical chart, share/export and extra visual polish. Preserve the two same-size quotes, timestamped marks and fees, an explicit inconclusive state, labeled replay, attribution and reproducible setup. Commit after each build milestone and report what works, the next dependency and schedule status. No build or deployment was started during research.

