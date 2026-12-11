// Opinion Wall — Pages Function: dynamic sitemap (D07, 2026-12-10).
//
// GET /sitemap.xml returns a valid XML sitemap of canonical (apex)
// URLs: the indexable static pages plus every leader in the DB
// (static roster + DB-only leaders, so leaders added after the last
// build are listed without waiting for a rebuild). Login, signup,
// submit, profile, admin, upload-portrait and review-portraits are
// utility / private pages and are NOT listed (D07 acceptance: no
// login / error / duplicate pages). If the DB cannot be reached, the
// sitemap still returns the static pages rather than erroring.
// Search Console submission is the owner's job (Li).

// Weekly PK Events (Li, 2026-12-10): the /events/ list plus each live
// PK detail page. Add a new /pk/<slug>/ here whenever a weekly event
// is scheduled in src/data/pk-events.ts.
const STATIC_PATHS = ["/", "/legal/", "/points/", "/portrait-guide/", "/events/", "/pk/israel-leadership-change-2026/"];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function onRequest(context) {
  const slugs = [];
  const url = (context.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = context.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (url && anonKey) {
    try {
      const res = await fetch(
        `${url}/rest/v1/leaders?select=slug&order=slug.asc&limit=5000`,
        {
          headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
          signal: AbortSignal.timeout(10000),
        }
      );
      if (res.ok) {
        const rows = await res.json();
        for (const r of rows || []) {
          if (r && typeof r.slug === "string" && r.slug) slugs.push(r.slug);
        }
      }
    } catch {
      // DB unreachable: fall through with static pages only.
    }
  }

  const urls = [
    ...STATIC_PATHS.map((p) => `https://opinionwall.net${p}`),
    ...slugs.map((s) => `https://opinionwall.net/leader/${encodeURIComponent(s)}/`),
  ];
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n") +
    `\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
