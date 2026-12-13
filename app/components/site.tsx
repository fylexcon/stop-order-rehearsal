import Link from "next/link";
import Image from "next/image";

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <path fill="#d63821" d="M1 55 17 9h10L11 55zm16 0L33 9h10L27 55zm16 0L49 9l15 23z"/>
    </svg>
  );
}

export function Header({ workspace = false }: { workspace?: boolean }) {
  return (
    <header className="topbar">
      <div className="wrap">
        <Link href="/" className="brand">
          <Logo size={35} />
          Stop Rehearsal
        </Link>
        <nav className="nav" aria-label="Main">
          <Link href="/#examples" className="nav-wide">Examples</Link>
          <Link href="/wallet" className="nav-wide">Your wallet</Link>
          <Link href="/study" className="nav-wide">Study</Link>
          <Link href="/#how" className="nav-wide">How it works</Link>
          <Link href="/#faq">FAQ</Link>
          {workspace
            ? <a className="nav-open" href="#settings">Edit settings <span aria-hidden="true">↓</span></a>
            : <Link className="nav-open" href="/app">Open app <span aria-hidden="true">→</span></Link>}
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

export function Footer({ children }: { children?: React.ReactNode } = {}) {
  return (
    <footer className="footer">
      {children}
      <div className="wrap">
        <div>
          <div>Stop Rehearsal: replay a stop-loss against a Solana pool&apos;s real trades.</div>
          <div>Not financial advice. Read-only: no signing, no orders, no custody.</div>
        </div>
        <div style={{ display: "grid", gap: 4, textAlign: "right" }}>
          <PoweredBy />
          <span>Onchain DEX data via the CoinGecko API (GeckoTerminal). Transaction checks via Solana RPC.</span>
          <span>
            <Link href="/app">App</Link> · <Link href="/study">Study</Link> · <Link href="/#faq">FAQ</Link> ·{" "}
            <a href="https://github.com/fylexcon/stop-order-rehearsal" target="_blank" rel="noopener noreferrer">
              Source
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
