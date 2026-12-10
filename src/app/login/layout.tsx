import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Log in",
  "Log in to Opinion Wall to post under your account name, skip the ad, and keep your stances across devices. Login is optional — you can also post anonymously.",
  "/login/"
);

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
