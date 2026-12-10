// Opinion Wall — Pages Function: DB-only leader URLs must return 200
// with REAL per-leader share previews (D05, 2026-12-10).
//
// A leader added from the site (admin add / approve-and-add /
// auto-review) lives in the DB but has no pre-rendered page until the
// next build, so a direct visit to /leader/<slug>/ used to get HTTP
// 404 even though the 404 shell client-renders the leader fine.
// This Function runs only for /leader/* (see _routes.json, generated
// by Pages CI from the functions/ directory). It first lets the static
// asset server answer (context.next): pre-rendered leader pages pass
// through untouched with their real HTML. Only when there is no static
// page (a leader added after the last build, or an unknown slug) does
// it re-serve the custom 404 shell — which client-renders the leader
// via DbLeaderFallback, or "Leader not found" for an unknown slug —
// with status 200 instead of 404, so the URL is a real page and not
// a dead link.
//
// D05: when the slug IS a DB leader, the Function also injects that
// leader's own <title>, description, OG + Twitter preview tags into
// the shell HTML (the shell only carries the generic site metadata),
// and drops the shell's robots noindex so the page can be indexed.
// Unknown slugs keep the shell (still noindex, still the
// "Leader not found" client message), minus the shell's homepage
// canonical link, which would be wrong for that URL. No vote,
// moderation, auth or backend behavior changes; this only changes the
// HTML head + status of the shell response.
// NOTE (D06): the <link rel="canonical"> injection for these shell
// pages is done below — a real DB leader gets its own apex canonical,
// an unknown slug gets none (the shell's homepage canonical would be
// wrong for a soft-404 URL).

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function photoOgUrl(photo) {
  if (!photo) return null;
  if (/^https?:\/\//.test(photo)) return photo;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photo)}`;
}

function replaceMeta(html, attr, value, content) {
  // Replace <meta property|name="attr" content="..."/> if present,
  // otherwise insert the tag just before </head>.
  const re = new RegExp(
    `<meta\\s+(?:property|name)="${attr}"\\s+content="[^"]*"\\s*/?>`,
    "i"
  );
  const tag = `<meta ${value}="${attr}" content="${esc(content)}"/>`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/head>/i, `${tag}</head>`);
}

async function fetchDbLeader(env, slug) {
  const url = (env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!url || !anonKey) return null;
  try {
    const res = await fetch(
      `${url}/rest/v1/leaders?select=name_en,role_en,country_en,photo_url&slug=eq.${encodeURIComponent(slug)}`,
      {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const r = rows && rows[0];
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

export async function onRequest(context) {
  const response = await context.next();
  if (response.status !== 404) return response;

  // Only /leader/<slug>/ gets the leader treatment.
  const pathname = new URL(context.request.url).pathname;
  const m = pathname.match(/^\/leader\/([^/]+)\/?$/);
  if (!m) {
    return new Response(response.body, { status: 200, headers: response.headers });
  }
  const slug = decodeURIComponent(m[1]);
  const leader = await fetchDbLeader(context.env, slug);
  if (!leader) {
    // Unknown slug: keep the shell exactly as-is, except drop the
    // shell's homepage canonical (it would be wrong for this URL) —
    // the page stays noindex with generic metadata, only the status
    // changes to 200.
    const shellHtml = await response.text();
    const cleaned = shellHtml.replace(/<link\s+rel="canonical"[^>]*>/i, "");
    const headers = new Headers(response.headers);
    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(cleaned, { status: 200, headers });
  }

  const title = `${leader.name} — ${leader.role} | Opinion Wall`;
  const description = `See what people say about ${leader.name} (${leader.role}, ${leader.country}) on Opinion Wall — PROS vs CONS voted by real people. Community scores are voluntary user ratings, not representative polls.`;
  const pageUrl = `https://opinionwall.net/leader/${slug}/`;
  const image = photoOgUrl(leader.photo) || "https://opinionwall.net/logo.png";

  let html = await response.text();
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${esc(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${esc(description)}"/>`
  );
  // A real leader page is indexable — drop the 404 shell's noindex.
  html = html.replace(/<meta\s+name="robots"\s+content="noindex"\s*\/?>/i, "");
  // The generic logo OG image has width/height tags that do not apply
  // to a leader portrait — drop them with the image itself.
  html = html.replace(/<meta\s+property="og:image:width"[^>]*>/i, "");
  html = html.replace(/<meta\s+property="og:image:height"[^>]*>/i, "");
  html = replaceMeta(html, "og:title", "property", title);
  html = replaceMeta(html, "og:description", "property", description);
  html = replaceMeta(html, "og:url", "property", pageUrl);
  html = replaceMeta(html, "og:image", "property", image);
  html = replaceMeta(html, "og:type", "property", "profile");
  html = replaceMeta(html, "twitter:title", "name", title);
  html = replaceMeta(html, "twitter:description", "name", description);
  html = replaceMeta(html, "twitter:image", "name", image);
  // D06: self-referencing canonical on the apex host.
  if (/<link\s+rel="canonical"[^>]*>/i.test(html)) {
    html = html.replace(/<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${pageUrl}"/>`);
  } else {
    html = html.replace(/<\/head>/i, `<link rel="canonical" href="${pageUrl}"/></head>`);
  }

  const headers = new Headers(response.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  return new Response(html, { status: 200, headers });
}
