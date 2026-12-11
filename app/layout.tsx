import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteUrl } from "./site-url";

const inter = localFont({ src: "./fonts/inter.woff2", weight: "100 900", variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Stop Rehearsal",
  description: "Replay your stop-loss against a Solana pool's real trades before you set it.",
  metadataBase: new URL(siteUrl()),
  alternates: { canonical: "/" },
  openGraph: {
    title: "Stop Rehearsal",
    description: "Replay your stop-loss against a Solana pool's real trades before you set it.",
    images: ["/api/og"],
  },
  twitter: { card: "summary_large_image", images: ["/api/og"] },
};

import "./globals.css";
import { Motion } from "./components/motion";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        {children}
        <Motion />
      </body>
    </html>
  );
}
