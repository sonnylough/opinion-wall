// Opinion Wall — DB leader fallback (Li, 2026-12-07).
// A leader added from the site (admin add / approve-and-add /
// auto-review) lives in the DB leaders table but has no static HTML:
// the static export only prerenders slugs in generateStaticParams.
// This component loads the leader from the DB by slug and renders
// the normal detail page. If the DB has no such leader either, it
// shows a plain "leader not found" message (no notFound() call —
// this is a client component, and calling notFound here would loop
// back through not-found.tsx, which renders this same component).

"use client";

import { useEffect, useState } from "react";
import { supabase, isBackendConfigured } from "@/lib/supabase";
import { leaderFromDbRow, Leader } from "@/data/leaders";
import { LEADER_ROSTER_FIELDS } from "@/lib/roster-fields";
import DetailClient from "./DetailClient";

export default function DbLeaderFallback({ slug }: { slug: string }) {
  const [leader, setLeader] = useState<Leader | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!isBackendConfigured || !supabase) { setDone(true); return; }
      const { data } = await supabase
        .from("leaders")
        .select(LEADER_ROSTER_FIELDS)
        .eq("slug", slug)
        .maybeSingle();
      if (!alive) return;
      if (data) {
        setLeader(leaderFromDbRow({
          slug: data.slug as string,
          name_en: data.name_en as string,
          name_zh: data.name_zh as string | null,
          country_code: data.country_code as string,
          country_en: data.country_en as string,
          country_zh: data.country_zh as string | null,
          continent: data.continent as string,
          role_en: data.role_en as string,
          role_zh: data.role_zh as string | null,
          photo_url: data.photo_url as string | null,
          created_at: data.created_at as string | null,
        }));
      }
      setDone(true);
    })();
    return () => { alive = false; };
  }, [slug]);

  if (leader) return <DetailClient leader={leader} />;
  if (!done) {
    return <p style={{ padding: 40, textAlign: "center", color: "#666" }}>Loading…</p>;
  }
  // No static leader and no DB leader: this is a real 404. The
  // server page would call notFound(); this client fallback renders
  // the same outcome as plain text (see header comment).
  return (
    <div style={{ padding: 60, textAlign: "center" }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Leader not found</h1>
      <p style={{ color: "#666" }}>
        This figure is not in the directory yet. You can nominate them from the homepage.
      </p>
      <p style={{ marginTop: 16 }}>
        <a href="/" style={{ color: "#1d4ed8" }}>← Back to the ranking</a>
      </p>
    </div>
  );
}
