// Opinion Wall — leader detail page.
// The client part (DetailClient) computes everything live from the
// Supabase reasons/endorsements for this leader: PROS/CONS bar, walls,
// radar and grade all come from live vote units, never from the static
// seed numbers. The breadcrumb (Home > Country > Name) lives in the
// client so it follows the UI language.

import type { Metadata } from "next";
import { LEADERS, getLeader } from "@/data/leaders";
import DetailClient from "./DetailClient";
import DbLeaderFallback from "./DbLeaderFallback";

// D05 (2026-12-10): one unique title / description / share preview per
// leader. The description states plainly that community scores are
// voluntary user ratings — never a representative poll. The portrait
// (Commons filename or full URL) becomes the OG image.
function photoOgUrl(photo: string | null | undefined): string | undefined {
  if (!photo) return undefined;
  if (/^https?:\/\//.test(photo)) return photo;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photo)}`;
}

function leaderMetadata(name: string, role: string, country: string, slug: string, photo: string | null | undefined): Metadata {
  const title = `${name} — ${role} | Opinion Wall`;
  const description = `See what people say about ${name} (${role}, ${country}) on Opinion Wall — PROS vs CONS voted by real people. Community scores are voluntary user ratings, not representative polls.`;
  const url = `https://opinionwall.net/leader/${slug}/`;
  const image = photoOgUrl(photo) || "https://opinionwall.net/logo.png";
  return {
    title,
    description,
    // D06: self-referencing canonical (apex host).
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "profile",
      images: [{ url: image, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

// DB-only leader row (built-time only, same REST pattern as
// generateStaticParams below): a leader added from the site after the
// roster was cut has no static entry, but still gets real metadata.
async function fetchDbLeaderMeta(slug: string): Promise<{ name: string; role: string; country: string; photo: string | null } | null> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!url || !anonKey) return null;
  try {
    const res = await fetch(
      `${url}/rest/v1/leaders?select=name_en,role_en,country_en,photo_url&slug=eq.${encodeURIComponent(slug)}`,
      {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { name_en?: unknown; role_en?: unknown; country_en?: unknown; photo_url?: unknown }[];
    const r = rows?.[0];
    if (!r || typeof r.name_en !== "string") return null;
    return {
      name: r.name_en,
      role: typeof r.role_en === "string" ? r.role_en : "",
      country: typeof r.country_en === "string" ? r.country_en : "",
      photo: typeof r.photo_url === "string" ? r.photo_url : null,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const leader = getLeader(params.slug);
  if (leader) {
    return leaderMetadata(leader.nameEn, leader.roleEn, leader.countryEn, leader.slug, leader.photoFile);
  }
  const db = await fetchDbLeaderMeta(params.slug);
  if (db) {
    return leaderMetadata(db.name, db.role, db.country, params.slug, db.photo);
  }
  // Unknown slug: no leader to preview — keep it out of the index.
  return {
    title: "Leader not found | Opinion Wall",
    description: "This politician is not in the Opinion Wall directory yet.",
    robots: { index: false },
  };
}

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
