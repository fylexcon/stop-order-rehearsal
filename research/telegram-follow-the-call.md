# Telegram call channels: Follow-the-Call check

Research only. Go/no-go to Selim by 10 Dec 2026, 19:00 TR. No build without Selim's yes.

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

Pending.

## 4. Feasibility run

Pending.

## 5. Verdict

Pending.
