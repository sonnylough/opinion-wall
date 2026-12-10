import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Portrait Guide",
  "Opinion Wall portrait standards: exactly 1200×1600 JPEG, faithful likeness in a clearly illustrated style, public-domain / CC0 / CC BY sources only.",
  "/portrait-guide/"
);

export default function PortraitGuideLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
