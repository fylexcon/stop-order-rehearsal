import { Count } from "../components/motion";
import type { Metadata } from "next";
import { ViewTransition } from "react";
import Link from "next/link";
import { Header, Footer, PoweredBy } from "../components/site";
import { StudyStrip } from "../components/study-strip";
import { distanceCurve, rows, study, studyStats } from "@/lib/study.mjs";

const fmtPct = (rate: number, digits = 2) => (rate * 100).toFixed(digits) + "%";

export const metadata: Metadata = {
  title: `${study.pools}-pool stop study · Stop Rehearsal`,
  description: `Observed 10% stop touch (${study.touchRate} median) and post-touch recovery (${study.recoveryRate} median) across ${study.pools} Solana pools from CoinGecko 15-minute candles.`,
};

export default function StudyPage() {
  const sorted = [...rows].sort(
    (a, b) => b.touchRate - a.touchRate || (b.recoveryRate ?? -1) - (a.recoveryRate ?? -1) || a.name.localeCompare(b.name),
  );
  const touchScaleMax = Math.max(0.01, studyStats.touch.max);

  return (
    <>
      <Header />
      <ViewTransition enter="page-in" exit="page-out" default="none">
        <main className="wrap study-page" id="main">
          <header className="study-page-header">
            <p className="eyebrow">{study.pools}-pool study</p>
            <h1>A <em>10% stop</em> across {study.pools} Solana pools.</h1>
            <p className="lead">
              The median pool touched the stop in <strong>{study.touchRate}</strong> of overlapping 24-hour windows. Among the {study.touchedPools} pools with a touch, a median <strong>{study.recoveryRate}</strong> of touched windows closed back above it.
            </p>
            <div className="study-actions">
              <a className="btn primary" href="/study.csv" download>
                Download CSV ({study.pools} pools)
              </a>
              <Link className="btn" href="/app">
                Test your own stop <span aria-hidden="true">→</span>
              </Link>
              <PoweredBy />
            </div>
            <div className="hint">CoinGecko · 15-minute candles · 10 days ending Dec 10, 2026 at 12:00 UTC</div>
          </header>

          <section className="stack" aria-label="Study distribution">
            <div className="metrics study-summary-metrics">
              <div className="metric">
                <div className="k">Median touch rate ({study.pools} pools)</div>
                <div className="v"><Count value={study.touchRate} /></div>
                <div className="hint">Spread {fmtPct(studyStats.touch.min, 1)}–{fmtPct(studyStats.touch.max, 1)}</div>
              </div>
              <div className="metric">
                <div className="k">Median recovery ({study.touchedPools} touched pools)</div>
                <div className="v"><Count value={study.recoveryRate} /></div>
                <div className="hint">Spread {fmtPct(studyStats.recovery.min, 1)}–{fmtPct(studyStats.recovery.max, 1)}</div>
              </div>
              <div className="metric">
                <div className="k">Total 24h windows checked</div>
                <div className="v"><Count value={studyStats.totalWindows.toLocaleString("en-US")} /></div>
                <div className="hint">{studyStats.totalTouches.toLocaleString("en-US")} touches · {studyStats.totalRecoveries.toLocaleString("en-US")} closed above</div>
              </div>
              <div className="metric">
                <div className="k">Pools with ≥1 touch</div>
                <div className="v">{study.touchedPools} of {study.pools}</div>
                <div className="hint">{studyStats.untouchedPools} pools never hit −10%</div>
              </div>
            </div>

            <div className="card stack">
              <StudyStrip rows={rows} study={study} stats={studyStats} />
            </div>
          </section>

          <section className="card stack" aria-labelledby="distance-title">
            <div className="result-caption">
              <div>
                <h2 id="distance-title">Every stop distance, same {study.pools} pools</h2>
                <div className="hint">
                  The same {distanceCurve[0].windows.toLocaleString("en-US")} windows, counted at six stop distances. Rates here are pooled: all touches divided by all windows.
                </div>
              </div>
              <Link className="btn" href="/app">Try the ladder in the app <span aria-hidden="true">→</span></Link>
            </div>
            <div className="table-wrap">
              <table className="study-table distance-table">
                <thead>
                  <tr>
                    <th scope="col">Stop</th>
                    <th scope="col" className="num-col">Pools touched</th>
                    <th scope="col" className="num-col">Touches</th>
                    <th scope="col" className="bar-col">Touch rate</th>
                    <th scope="col" className="bar-col">Closed back above</th>
                  </tr>
                </thead>
                <tbody>
                  {distanceCurve.map(d => (
                    <tr key={d.pct} className={d.pct === 10 ? "is-headline" : undefined}>
                      <td><strong className="num">−{d.pct}%</strong>{d.pct === 10 ? <span className="hint"> headline</span> : null}</td>
                      <td className="num num-col" data-label="Pools touched">{d.touchedPools} of {d.pools}</td>
                      <td className="num num-col" data-label="Touches">{d.touches.toLocaleString("en-US")}</td>
                      <td className="bar-col" data-label="Touch rate">
                        <div className="rate-cell">
                          <span className="num">{fmtPct(d.touchRate)}</span>
                          <span className="rate-bar" aria-hidden="true">
                            <span style={{ width: `${(d.touchRate / distanceCurve[0].touchRate) * 100}%`, background: "var(--accent)" }} />
                          </span>
                        </div>
                      </td>
                      <td className="bar-col" data-label="Closed back above">
                        {d.recoveryRate === null ? (
                          <span className="muted">— (no touch)</span>
                        ) : (
                          <div className="rate-cell">
                            <span className="num">{fmtPct(d.recoveryRate)}</span>
                            <span className="rate-bar" aria-hidden="true">
                              <span style={{ width: `${d.recoveryRate * 100}%`, background: "var(--up)" }} />
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              A tighter stop is touched far more often, and about {fmtPct(distanceCurve[0].recoveryRate ?? 0, 0)} of −5% touches closed back above the stop by the end of the
              window. Wider stops are touched rarely, but by fewer pools, so their rates rest on a handful of pools ({distanceCurve[5].touchedPools} pools touched −30%).
            </p>
          </section>

          <section className="card stack" aria-labelledby="pool-table-title">
            <div className="result-caption">
              <div>
                <h2 id="pool-table-title">Per-pool counts ({study.pools} pools)</h2>
                <div className="hint">Sorted by 10% stop touch rate. Same rows exported in /study.csv.</div>
              </div>
              <a className="btn" href="/study.csv" download>Download CSV</a>
            </div>
            <div className="table-wrap">
              <table className="study-table">
                <thead>
                  <tr>
                    <th scope="col">Pool</th>
                    <th scope="col" className="num-col">24h windows</th>
                    <th scope="col" className="num-col">Touches</th>
                    <th scope="col" className="bar-col">Touch rate</th>
                    <th scope="col" className="num-col">Closed above</th>
                    <th scope="col" className="bar-col">Recovery rate</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.pool}>
                      <td>
                        <div className="study-pool-name">{r.name}</div>
                        <a
                          className="hint"
                          href={`https://solscan.io/account/${r.pool}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {r.pool.slice(0, 4)}…{r.pool.slice(-4)} on Solscan ↗
                        </a>
                      </td>
                      <td className="num num-col" data-label="24h windows">{r.windows.toLocaleString("en-US")}</td>
                      <td className="num num-col" data-label="Touches">{r.touches.toLocaleString("en-US")}</td>
                      <td className="bar-col" data-label="Touch rate">
                        <div className="rate-cell">
                          <span className="num">{fmtPct(r.touchRate)}</span>
                          <span className="rate-bar" aria-hidden="true">
                            <span style={{ width: `${(r.touchRate / touchScaleMax) * 100}%`, background: "var(--accent)" }} />
                          </span>
                        </div>
                      </td>
                      <td className="num num-col" data-label="Closed above">{r.recoveries.toLocaleString("en-US")}</td>
                      <td className="bar-col" data-label="Recovery rate">
                        {r.recoveryRate === null ? (
                          <span className="muted">— (no touch)</span>
                        ) : (
                          <div className="rate-cell">
                            <span className="num">{fmtPct(r.recoveryRate)}</span>
                            <span className="rate-bar" aria-hidden="true">
                              <span style={{ width: `${r.recoveryRate * 100}%`, background: "var(--up)" }} />
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="notice" aria-label="Study method and limits">
            <strong>Method and limits:</strong> Each headline rate is the median of per-pool rates, not a pooled average.
            Recovery covers only the {study.touchedPools} pools that had at least one touch; the {studyStats.untouchedPools} untouched pools
            are left blank in the CSV. Rolling 24-hour windows overlap every 15-minute candle. Any candle low at least 10% below the window’s
            starting price (first 15-minute close) counts as a touch even without a confirmed sell, and a recovery counts any touched window whose final close ended back
            above the stop (which can include a longer dip than a “wick only” replay). Past windows do not predict future stops.
          </section>
        </main>
      </ViewTransition>
      <Footer />
    </>
  );
}
