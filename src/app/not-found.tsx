// Opinion Wall — global 404 page (client component).
// Static export serves this for any path with no prerendered HTML —
// which includes /leader/<slug>/ for leaders added from the site
// (admin add / auto-review): their slug has no static page, so a
// direct visit lands here. In that case, hand off to DbLeaderFallback,
// which loads the leader from the DB and renders the normal detail
// page. Every other unknown path gets the plain not-found message.

"use client";

import { useEffect, useState } from "react";
import DbLeaderFallback from "./leader/[slug]/DbLeaderFallback";

export default function NotFound() {
  const [leaderSlug, setLeaderSlug] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const m = window.location.pathname.match(/^\/leader\/([^/]+)\/?$/);
    setLeaderSlug(m ? decodeURIComponent(m[1]) : null);
    setChecked(true);
  }, []);

  if (!checked) return null;
  // Same 1600px centered container as the static detail page
  // (page.tsx). Without it, a DB-only leader's page renders
  // full-width — the header/footer have their own caps, so the page
  // looks broken (Li, 2026-12-07: Yao Huaming's page was very wide).
  if (leaderSlug) return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
      <DbLeaderFallback slug={leaderSlug} />
    </div>
  );
  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "60px 16px", textAlign: "center" }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Page not found</h1>
      <p style={{ color: "#666" }}>This page does not exist.</p>
      <p style={{ marginTop: 16 }}>
        <a href="/" style={{ color: "#1d4ed8" }}>← Back to the ranking</a>
      </p>
    </div>
  );
}
