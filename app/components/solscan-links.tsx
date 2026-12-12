import { short } from "./format";
import { SOLANA_BADGE } from "@/lib/share.mjs";

type Props = { pool?: string; mint?: string; tx?: string | null; verified: boolean };

export function SolscanLinks({ pool, mint, tx, verified }: Props) {
  return (
    <div className="hint solscan-links">
      Solscan
      {pool && <a href={`https://solscan.io/account/${pool}`} target="_blank" rel="noopener noreferrer">Pool {short(pool)}</a>}
      {mint && <a href={`https://solscan.io/token/${mint}`} target="_blank" rel="noopener noreferrer">Mint {short(mint)}</a>}
      {tx && <a href={`https://solscan.io/tx/${tx}`} target="_blank" rel="noopener noreferrer">Transaction ↗</a>}
      {verified && <span className="tag observed">{SOLANA_BADGE}</span>}
    </div>
  );
}
