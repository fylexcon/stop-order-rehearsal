import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stop Rehearsal",
  description: "Replay your stop-loss against a Solana pool's real trades before you set it.",
};

import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
