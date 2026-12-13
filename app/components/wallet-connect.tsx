"use client";

import { useState } from "react";

type Provider = { isPhantom?: boolean; connect: () => Promise<{ publicKey: { toString(): string } }> };

/** Read-only: asks the wallet for its public address only. Nothing is signed or sent. */
export function ConnectWallet() {
  const [note, setNote] = useState<string | null>(null);
  async function connect() {
    const w = window as unknown as { phantom?: { solana?: Provider }; solana?: Provider };
    const provider = w.phantom?.solana ?? w.solana;
    if (!provider?.connect) {
      setNote("No Solana wallet extension found. Paste your address instead.");
      return;
    }
    try {
      const { publicKey } = await provider.connect();
      window.location.assign(`/wallet?address=${encodeURIComponent(publicKey.toString())}`);
    } catch {
      setNote("The wallet did not share an address. Paste it instead.");
    }
  }
  return (
    <div className="wallet-connect">
      <button type="button" className="btn" onClick={connect}>Use my wallet’s address</button>
      {note ? <span className="hint" role="status">{note}</span> : null}
    </div>
  );
}
