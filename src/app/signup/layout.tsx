import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Sign up",
  "Create a free Opinion Wall account to nominate politicians, post PROS and CONS under your name, and earn points for contributions. Free forever.",
  "/signup/"
);

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
