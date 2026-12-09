// Opinion Wall — leader detail page.
// The client part (DetailClient) computes everything live from the
// Supabase reasons/endorsements for this leader: PROS/CONS bar, walls,
// radar and grade all come from live vote units, never from the static
// seed numbers. The breadcrumb (Home > Country > Name) lives in the
// client so it follows the UI language.

import { LEADERS, getLeader } from "@/data/leaders";
import DetailClient from "./DetailClient";
import DbLeaderFallback from "./DbLeaderFallback";

export async function generateStaticParams() {
  const slugs = new Set(LEADERS.map((l) => l.slug));
  // DB-only leaders (added from the site after the roster was cut) get
  // pre-rendered pages too, so their URLs return 200 with real HTML
  // instead of relying on the client fallback. Fail-safe: if the DB
  // cannot be reached at build time, fall back to the static roster —
  // the Pages Function still serves those URLs with 200.
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (url && anonKey) {
    try {
      const res = await fetch(
        `${url}/rest/v1/leaders?select=slug&limit=5000`,
        {
          headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
          signal: AbortSignal.timeout(15000),
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as { slug?: unknown }[];
        for (const r of rows) {
          if (r && typeof r.slug === "string" && r.slug) slugs.add(r.slug);
        }
      } else {
        console.warn(
          `[generateStaticParams] leaders fetch HTTP ${res.status} — using static roster only`
        );
      }
    } catch (err) {
      console.warn(
        `[generateStaticParams] leaders fetch failed — using static roster only: ${err}`
      );
    }
  }
  return [...slugs].map((slug) => ({ slug }));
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
