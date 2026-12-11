import { redirect } from "next/navigation";
import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "PK Events",
  "One head-to-head PK every week on Opinion Wall — pick a side and vote. Community votes are voluntary user ratings, not representative polls.",
  "/events/"
);

export default function EventsLayout({ children }: { children: React.ReactNode }) {
  // Events page HIDDEN (Li, 2026-12-10 22:35): PK was pushed live before
  // it was done — redirect to home until the design is settled.
  redirect("/");
  return <>{children}</>;
}
