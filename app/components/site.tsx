import Link from "next/link";
import Image from "next/image";

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="sa" x1="8" y1="60" x2="56" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#141110"/><stop offset="1" stopColor="#2e2723"/></linearGradient></defs>
      <rect width="64" height="64" rx="17" fill="url(#sa)"/>
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="16.3" fill="none" stroke="#fff" strokeOpacity=".08" strokeWidth="1.5"/>
      <path d="M9 38h46" stroke="#e0533a" strokeWidth="3.4" strokeLinecap="round"/>
      <path d="M10 20l9 6.5 6.5-4.5 9.5 22.5 7.5-12.5L54 18" fill="none" stroke="#fffdf8" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="35" cy="44.5" r="6.4" fill="#e0533a" stroke="#1a1614" strokeWidth="2.6"/>
    </svg>
  );
}

export function Header({ workspace = false }: { workspace?: boolean }) {
  return (
    <header className="topbar">
      <div className="wrap">
        <Link href="/" className="brand">
          <Logo size={27} />
          Stop Rehearsal
        </Link>
        <nav className="nav" aria-label="Main">
          <Link href="/#examples" className="nav-wide">Examples</Link>
          <Link href="/#study" className="nav-wide">Study</Link>
          <Link href="/#how" className="nav-wide">How it works</Link>
          <Link href="/#faq">FAQ</Link>
          {workspace
            ? <a className="nav-open" href="#settings">Edit settings <span aria-hidden="true">↓</span></a>
            : <Link className="nav-open" href="/app">Open replay <span aria-hidden="true">→</span></Link>}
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
          <span>Onchain DEX data via GeckoTerminal. Transaction checks via Solana RPC.</span>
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
