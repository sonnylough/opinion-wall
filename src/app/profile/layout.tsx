import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "My Profile",
  "Your Opinion Wall profile: level, points, posts and nominations.",
  "/profile/",
  { noIndex: true }
);

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
