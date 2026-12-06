import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import Header, { Footer } from "@/components/Header";
import HelpPopup from "@/components/HelpPopup";

export const metadata: Metadata = {
  title: "Opinion Wall — Global Politicians Reputation Ranking",
  description:
    "Opinion Wall is a global, user-driven platform for ranking and debating political leaders. PROS vs CONS, voted by real people — no donations, no political ads, no paid ranking.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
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
