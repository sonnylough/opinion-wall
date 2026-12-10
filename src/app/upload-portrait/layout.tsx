import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Upload a Portrait",
  "Contribute a portrait for a politician on Opinion Wall: exactly 1200×1600 JPEG, faithful likeness, public-domain / CC0 / CC BY only.",
  "/upload-portrait/",
  { noIndex: true }
);

export default function UploadPortraitLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
