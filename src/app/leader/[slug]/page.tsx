// Opinion Wall — leader detail page.
// The client part (DetailClient) computes everything live from the
// Supabase reasons/endorsements for this leader: PROS/CONS bar, walls,
// radar and grade all come from live vote units, never from the static
// seed numbers. The breadcrumb (Home > Country > Name) lives in the
// client so it follows the UI language.

import { notFound } from "next/navigation";
import { LEADERS, getLeader } from "@/data/leaders";
import DetailClient from "./DetailClient";

export function generateStaticParams() {
  return LEADERS.map((l) => ({ slug: l.slug }));
}

export default function LeaderPage({ params }: { params: { slug: string } }) {
  const leader = getLeader(params.slug);
  if (!leader) notFound();
  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
      <DetailClient leader={leader} />
    </div>
  );
}
