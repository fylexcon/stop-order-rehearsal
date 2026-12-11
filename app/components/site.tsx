import Link from "next/link";
import Image from "next/image";

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="7" fill="none" stroke="currentColor" />
      <path d="M5 7 L9 10 L11 9 L15 17 L19 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="4" x2="20" y1="13.5" y2="13.5" stroke="var(--accent)" strokeWidth="1.4" />
    </svg>
  );
}

export function Header() {
  return (
    <header className="topbar">
      <div className="wrap">
        <Link href="/" className="brand">
          <Logo size={27} />
          Stop Rehearsal
        </Link>
        <nav className="nav" aria-label="Main">
          <Link href="/#how" className="nav-wide">How it works</Link>
          <Link href="/#examples" className="nav-wide">Examples</Link>
          <Link href="/#faq">FAQ</Link>
          <Link className="nav-open" href="/app">Open replay <span aria-hidden="true">→</span></Link>
        </nav>
      </div>
    </header>
  );
}

export function PoweredBy() {
  return (
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="gecko-badge">
      <Image src="/brand/coingecko.svg" width={19} height={19} alt="" unoptimized />
      <span>Powered by <strong>CoinGecko</strong></span><span aria-hidden="true">↗</span>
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
