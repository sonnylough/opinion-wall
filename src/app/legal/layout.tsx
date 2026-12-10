import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Legal & Rules",
  "Opinion Wall's community rules, moderation policy, privacy, points rules and the Taiwan election blackout. Scores are voluntary user ratings, not representative polls.",
  "/legal/"
);

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
