import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import Header, { Footer } from "@/components/Header";
import HelpPopup from "@/components/HelpPopup";

const SITE_TITLE = "Opinion Wall — Global Politicians Reputation Ranking";
const SITE_DESC =
  "Opinion Wall is a global, user-driven platform for ranking and debating political leaders. PROS vs CONS, voted by real people — no donations, no political ads, no paid ranking.";

export const metadata: Metadata = {
  // D05 (2026-12-10): metadataBase makes every OG/Twitter URL absolute.
  // The apex domain is the canonical host (D06).
  metadataBase: new URL("https://opinionwall.net"),
  // D06: self-referencing canonical for the homepage. Route layouts and
  // leader generateMetadata override this with their own URL.
  alternates: { canonical: "https://opinionwall.net/" },
  title: SITE_TITLE,
  description: SITE_DESC,
  openGraph: {
    type: "website",
    siteName: "Opinion Wall",
    url: "https://opinionwall.net/",
    title: SITE_TITLE,
    description: SITE_DESC,
    images: [{ url: "https://opinionwall.net/logo.png", width: 761, height: 216, alt: "Opinion Wall" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESC,
    images: ["https://opinionwall.net/logo.png"],
  },
  icons: {
    // ?v=2 cache-bust (Li, 2026-12-07): browsers cached the old "no
    // favicon" state and kept showing the default globe; a new URL
    // forces a fresh fetch. Bump the number whenever the icon changes.
    icon: "/favicon.ico?v=2",
    apple: "/apple-touch-icon.png?v=2",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Noto Serif SC — the Muse version's display serif (title, leader
            names, popup heading). Without it the stack falls back to
            Songti SC / SimSun / serif. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;700;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <AppProvider>
          <Header />
          <main>{children}</main>
          <Footer />
          <HelpPopup />
        </AppProvider>
      </body>
    </html>
  );
}
