import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "PK Events",
  "One head-to-head PK every week on Opinion Wall — pick a side and vote. Community votes are voluntary user ratings, not representative polls.",
  "/events/"
);

export default function EventsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
