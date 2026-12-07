// Opinion Wall — leader detail page.
// The client part (DetailClient) computes everything live from the
// Supabase reasons/endorsements for this leader: PROS/CONS bar, walls,
// radar and grade all come from live vote units, never from the static
// seed numbers. The breadcrumb (Home > Country > Name) lives in the
// client so it follows the UI language.

import { LEADERS, getLeader } from "@/data/leaders";
import DetailClient from "./DetailClient";
import DbLeaderFallback from "./DbLeaderFallback";

export function generateStaticParams() {
  return LEADERS.map((l) => ({ slug: l.slug }));
}

export default function LeaderPage({ params }: { params: { slug: string } }) {
  const leader = getLeader(params.slug);
  // Static export: /leader/<slug>/ is only prerendered for slugs in
  // generateStaticParams. A leader added from the site (admin add /
  // auto-review) lives in the DB but has no static HTML — the client
  // fallback below loads it from the DB instead of 404ing.
  if (!leader) {
    return (
      <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
        <DbLeaderFallback slug={params.slug} />
      </div>
    );
  }
  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
      <DetailClient leader={leader} />
    </div>
  );
}
