import { pageMeta } from "@/lib/pageMeta";

export const metadata = pageMeta(
  "Submit a Figure",
  "Nominate a politician who is missing from Opinion Wall. Figures are verified against Wikipedia and Wikidata and reviewed before they join the directory.",
  "/submit/"
);

export default function SubmitLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
