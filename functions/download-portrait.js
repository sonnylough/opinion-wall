// Opinion Wall — Pages Function: same-origin portrait proxy for the
// admin underlight download.
//
// The admin download button must always produce the page-displayed
// 1200×1600 crop. Loading the Wikimedia file directly from the
// browser (fetch / crossOrigin <img>) failed in the owner's browser:
// the Special:FilePath redirect chain breaks the CORS load there,
// and the old fallback then handed out the raw 1280×1818 thumb
// (Wikimedia rounds ?width=1200 up to a 1280 thumb). This Function
// fetches the file server-side — no browser CORS at all — and returns
// the bytes from the same origin, so the canvas path always works.
// Only Wikimedia Commons files (bare filenames, via ?file=) and
// allowlisted hosts (via ?src=) are proxied; anything else is
// rejected, so this cannot be used as an open proxy.

const ALLOWED_HOSTS = new Set([
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "commons.wikimedia.org",
  "sehkhslazwoofjijwghj.supabase.co",
]);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const file = url.searchParams.get("file");
  const src = url.searchParams.get("src");
  let target = null;
  if (file) {
    target = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1600`;
  } else if (src) {
    try {
      const u = new URL(src);
      if (ALLOWED_HOSTS.has(u.hostname)) target = src;
    } catch {
      // invalid URL — rejected below
    }
  }
  if (!target) {
    return new Response("Bad request", { status: 400 });
  }
  try {
    const res = await fetch(target, {
      headers: { "User-Agent": "OpinionWall/1.0 (admin portrait download)" },
    });
    if (!res.ok) return new Response("Upstream error", { status: 502 });
    const buf = await res.arrayBuffer();
    const headers = new Headers();
    headers.set("Content-Type", res.headers.get("Content-Type") || "image/jpeg");
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "public, max-age=86400");
    return new Response(buf, { status: 200, headers });
  } catch {
    return new Response("Upstream error", { status: 502 });
  }
}
