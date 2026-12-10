import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Admin",
  "Owner-only admin review platform for Opinion Wall.",
  "/admin/",
  { noIndex: true }
);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
