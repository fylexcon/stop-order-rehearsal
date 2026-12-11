import Link from "next/link";

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#0e151d" stroke="#2d3e50" />
      <path d="M5 8 L9 12 L12 9 L15 16 L19 13" fill="none" stroke="#eef3f8" strokeWidth="1.6" strokeLinejoin="round" />
      <line x1="4" x2="20" y1="14.5" y2="14.5" stroke="#ffb020" strokeWidth="1.6" />
    </svg>
  );
}

export function Header() {
  return (
    <header className="topbar">
      <div className="wrap">
        <Link href="/" className="brand">
          <Logo />
          Stop Rehearsal
        </Link>
        <nav className="nav" aria-label="Main">
          <Link href="/#how" className="nav-wide">How it works</Link>
          <Link href="/#faq">FAQ</Link>
          <Link className="nav-open" href="/app">Open app <span aria-hidden="true">↗</span></Link>
        </nav>
      </div>
    </header>
  );
}

export function PoweredBy() {
  return (
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="muted">
      Powered by CoinGecko API
    </a>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div>
          <div>Stop Rehearsal: replay a stop-loss against a Solana pool&apos;s real trades.</div>
          <div>Not financial advice. Read-only: no wallet, no orders, no custody.</div>
        </div>
        <div style={{ display: "grid", gap: 4, textAlign: "right" }}>
          <PoweredBy />
          <span>Onchain DEX data via GeckoTerminal. Proof via Solana RPC.</span>
          <span>
            <Link href="/app">App</Link> · <Link href="/#faq">FAQ</Link> ·{" "}
            <a href="https://github.com/fylexcon/stop-order-rehearsal" target="_blank" rel="noopener noreferrer">
              Source
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
