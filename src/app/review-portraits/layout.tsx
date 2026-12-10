import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Review Portraits",
  "Portrait review now lives inside the admin backend.",
  "/review-portraits/",
  { noIndex: true }
);

export default function ReviewPortraitsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
