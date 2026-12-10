import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Points Rules",
  "How Opinion Wall points work: earn points for nominations, portraits and well-liked reasons, and redeem 100 points for 30 days of Pro. Points never buy votes or ranking.",
  "/points/"
);

export default function PointsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
