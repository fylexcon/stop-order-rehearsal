import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Header, Footer, PoweredBy } from "../components/site";
import { ConnectWallet } from "../components/wallet-connect";
import { price, usd } from "../components/format";
import { clientIp } from "@/lib/ratelimit.mjs";
import { BASE58 } from "@/lib/coingecko.mjs";
import { holdingsRisk, RISK_PCTS, walletHoldings } from "@/lib/wallet.mjs";

export const metadata: Metadata = {
  title: "Rehearse the tokens you hold · Stop Rehearsal",
  description: "Paste a Solana address and replay a stop on each token it holds.",
  robots: { index: false },
};

type Row = { mint: string; amount: number; symbol: string | null; name: string | null; price: number | null; usd: number | null };

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const amountText = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 6 });

export default async function WalletPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).address;
  const address = typeof raw === "string" ? raw.trim() : "";
  const valid = BASE58.test(address);
  const out = valid ? await walletHoldings(address, { ip: clientIp({ headers: await headers() }) }) : null;
  const rows: Row[] = out?.status === 200 ? out.body.rows : [];
  const priced = rows.filter(r => r.usd != null);
  const unpriced = rows.filter(r => r.usd == null);
  const risk: Record<string, any> = priced.length ? await holdingsRisk(rows) : {};
  const checked = priced.filter(r => risk[r.mint] && !risk[r.mint].error);
  const hitAt = (pct: number) => checked.filter(r => risk[r.mint].ladder.find((l: any) => l.pct === pct)?.touched);
  const hm = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
  return (
    <>
      <Header />
      <main className="wrap wallet-page" id="main">
        <header className="workspace-heading">
          <div>
            <p className="eyebrow">Your holdings</p>
            <h1>Rehearse what you <em>hold.</em></h1>
          </div>
          <PoweredBy />
        </header>
        <p className="muted wallet-lead">
          Paste a Solana address. We read its public token balances from Solana RPC, price them with CoinGecko, and let you replay a stop on
          each one against the last 24 hours of real trades. Read-only: nothing is signed, and the address is not stored.
        </p>
        <div className="card wallet-form">
          <form action="/wallet" method="get" className="wallet-row">
            <label className="field">
              <span>Solana address</span>
              <input name="address" defaultValue={address} placeholder="wallet address" spellCheck={false} autoComplete="off" required />
            </label>
            <button className="btn primary" type="submit">Show holdings</button>
          </form>
          <ConnectWallet />
        </div>

        {address && !valid ? <p className="wallet-error" role="alert">That does not look like a Solana address.</p> : null}
        {out && out.status !== 200 ? <p className="wallet-error" role="alert">{out.body.error}</p> : null}
        {out?.status === 200 && out.body.priceError ? <p className="hint" role="status">{out.body.priceError}</p> : null}

        {out?.status === 200 ? (
          rows.length === 0 ? (
            <p className="muted">No fungible token balances on {short(address)}.</p>
          ) : (
            <section className="wallet-holdings" aria-labelledby="holdings-title">
              <h2 id="holdings-title">
                {priced.length} priced {priced.length === 1 ? "token" : "tokens"} on {short(address)}
              </h2>
              {checked.length ? (
                <div className="card risk-summary" role="group" aria-label="Stops over the last 24 hours">
                  <p className="eyebrow">Last 24 hours · {checked.length} largest {checked.length === 1 ? "holding" : "holdings"}</p>
                  <p className="risk-headline">
                    A 10% stop would have been touched on <strong>{hitAt(10).length} of {checked.length}</strong>.
                  </p>
                  <div className="risk-cells">
                    {RISK_PCTS.map(pct => (
                      <div key={pct} className={`risk-cell${hitAt(pct).length ? " is-hit" : ""}`}>
                        <span className="num">−{pct}%</span>
                        <strong className="num">{hitAt(pct).length}/{checked.length}</strong>
                        <span className="hint">{hitAt(pct).length ? hitAt(pct).map(r => (r.symbol ?? short(r.mint)).toUpperCase()).join(", ") : "none touched"}</span>
                      </div>
                    ))}
                  </div>
                  <p className="hint">
                    Stops measured from each token’s first price after {hm(checked.map(r => risk[r.mint].from)[0])} UTC, CoinGecko 15-minute candles on its highest-reserve pool. A touch is a candle low at or below the stop; open a replay to see the first sell and whether it was a wick or a gap.
                  </p>
                </div>
              ) : null}
              {priced.length ? (
                <ul className="holdings">
                  {priced.map(r => {
                    const label = r.symbol ? r.symbol.toUpperCase() : short(r.mint);
                    return (
                      <li key={r.mint} className="holding">
                        <div className="holding-name">
                          <strong>{label}</strong>
                          {r.name && r.name.toUpperCase() !== label ? <span className="hint">{r.name}</span> : null}
                        </div>
                        <div className="holding-nums num">
                          <span>{amountText(r.amount)}</span>
                          <span className="muted">{usd(r.usd)}</span>
                          {r.price != null ? <span className="hint">{price(r.price)}</span> : null}
                        </div>
                        {risk[r.mint] && !risk[r.mint].error ? (
                          <div className="holding-risk" aria-label="Stops over the last 24 hours">
                            {risk[r.mint].ladder.map((l: any) => (
                              <span key={l.pct} className={`risk-chip${l.touched ? " is-hit" : ""}`}>
                                −{l.pct}% {l.touched ? `hit ${hm(l.firstTouch)}` : "held"}
                              </span>
                            ))}
                            <span className="hint">
                              24h low {(((risk[r.mint].low - risk[r.mint].open) / risk[r.mint].open) * 100).toFixed(1)}% from open, now {(((risk[r.mint].last - risk[r.mint].open) / risk[r.mint].open) * 100).toFixed(1)}%
                              {risk[r.mint].traded < 96 ? ` · traded in ${risk[r.mint].traded} of 96 quarter-hours` : ""}
                            </span>
                          </div>
                        ) : risk[r.mint]?.error ? (
                          <div className="holding-risk"><span className="hint">{risk[r.mint].error}</span></div>
                        ) : null}
                        <div className="holding-actions">
                          <Link className="btn" href={`/app?mint=${r.mint}&stopPct=10`}>Rehearse 10% stop</Link>
                          <Link className="text-link" href={`/app?mint=${r.mint}&stopPct=5`}>5%</Link>
                          <Link className="text-link" href={`/app?mint=${r.mint}&stopPct=20`}>20%</Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted">CoinGecko has no price for any token on this address, so there is no pool to replay.</p>
              )}
              {unpriced.length ? (
                <details className="wallet-unpriced">
                  <summary>
                    {unpriced.length} more {unpriced.length === 1 ? "token" : "tokens"} CoinGecko does not price
                  </summary>
                  <p className="hint">Often airdropped spam. Without a CoinGecko pool there are no trades to replay, so these have no rehearse button.</p>
                  <ul className="wallet-unpriced-list">
                    {unpriced.map(r => (
                      <li key={r.mint} className="num">
                        <span>{r.symbol ? r.symbol.toUpperCase() : short(r.mint)}</span>
                        <span className="muted">{amountText(r.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <p className="hint">
                Balances from Solana RPC (confirmed) at {new Date(out.body.fetchedAt).toISOString().slice(11, 16)} UTC. Prices from CoinGecko onchain data. Each replay uses the token’s highest-reserve pool on CoinGecko and a stop below the
                window open, so it tests the stop distance, not your own entry.
              </p>
            </section>
          )
        ) : null}
      </main>
      <Footer />
    </>
  );
}
