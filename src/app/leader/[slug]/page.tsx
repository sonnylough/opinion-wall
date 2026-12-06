// Opinion Wall — leader detail page.
// Photo + PROS/CONS bar (percentages + counts, S/A/B/C grade by positive
// share) + two-column walls: supporters LEFT, opponents RIGHT, middle
// vertical line. Follow-ups do not count toward PROS% / CONS%.
// Composer below the walls (see components/PostComposer.tsx).

import Link from "next/link";
import { notFound } from "next/navigation";
import { LEADERS, getLeader, gradeOf, proShare } from "@/data/leaders";
import DetailClient from "./DetailClient";

export function generateStaticParams() {
  return LEADERS.map((l) => ({ slug: l.slug }));
}

export default function LeaderPage({ params }: { params: { slug: string } }) {
  const leader = getLeader(params.slug);
  if (!leader) notFound();
  const share = proShare(leader);
  const grade = gradeOf(leader);
  return (
    <div style={{ maxWidth: 1000, margin: "0 auto", padding: "24px 16px" }}>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>Home</Link>
        {" > "}
        <span>{leader.continent}</span>
        {" > "}
        <span style={{ color: "#111827", fontWeight: 600 }}>{leader.nameEn}</span>
      </nav>
      <DetailClient leader={leader} share={share} grade={grade} />
    </div>
  );
}
