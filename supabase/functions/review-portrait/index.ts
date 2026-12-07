// Opinion Wall — review-portrait Edge Function (Deno, Supabase).
// AI pre-review for portrait approvals (Li, 2026-12-06): before the
// OWNER approves a suggested portrait, the owner's client calls this
// function with the portrait file URL + the leader's name. The function
// fetches the image and asks gpt-4o (vision) to check:
//   (1) is this the named leader (faithful likeness),
//   (2) any uglification / caricature / cartoon style,
//   (3) any watermark or text in the image,
//   (4) any fake news-scene background (protest, courtroom, war,
//       historical event).
// It returns { pass, reasons[] } — reasons lists what failed (empty
// when it passes). The AI never approves or rejects by itself: the
// owner still makes the final call in approve_portrait, and the
// +10 portrait points are awarded only on approval.
//
// FIXED SPEC (Li, 2026-12-06 22:11): portraits must be exactly
// 1200 x 1600 px, JPEG only. The function checks JPEG dimensions
// itself (SOF marker) BEFORE calling the AI: a parseable JPEG of the
// wrong size fails immediately without spending an AI call. A file
// whose dimensions cannot be parsed (not a JPEG, or a truncated
// header) falls through to the AI check (fail open) — the owner
// makes the final call.
//
// NOT deployed by default and NOT connected in the static build.
// Deploy (needs a Supabase project + an OpenAI key):
//   supabase secrets set OPENAI_API_KEY=<key>     # never commit the key
//   supabase functions deploy review-portrait
// Without the key the function answers 503 and the owner reviews the
// portrait manually — a missing key never blocks an approval.
//
// Called from the browser (owner only) via
// supabase.functions.invoke("review-portrait",
//   { body: { file_url, leader_name } }).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = "gpt-4o";

const REVIEW_SYSTEM = `You are the portrait pre-review for Opinion Wall, a public directory of political figures. A contributor suggested a portrait for the named leader. Look at the image and return JSON only, exactly this shape: {"pass": true | false, "reasons": ["<short reason>", ...]}.
Pass only when ALL of these hold:
- Likeness: the image is a faithful likeness of the named leader — the same real person, recognisable by face. If the person in the image is clearly someone else, or unrecognisable, fail.
- Style: a dignified, clearly illustrated / artistic portrait (like a painted portrait). A photorealistic image that looks like a real photograph FAILS (deepfake risk). A cartoon, caricature, or abstract style FAILS.
- Dignity: no uglification, no exaggerated / distorted features, no mockery, no offensive symbols.
- Setting: a neutral studio headshot only (plain neutral background). A fake news scene — protest, courtroom, rally, war, historical event — FAILS.
- Clean image: no watermark (including an AI-generator mark) and no text anywhere in the image.
The "reasons" array lists every check that failed, one short sentence each, in English; empty when it passes. When in doubt about a single check, pass that check — the owner makes the final call. Never invent a failure you cannot see.`;

/**
 * Read JPEG dimensions from the SOF0 / SOF1 / SOF2 marker (0xFFC0 /
 * 0xFFC1 / 0xFFC2). Returns null when the bytes are not a JPEG or the
 * header is truncated / has no SOF before the scan data — the caller
 * treats that as "cannot tell" and falls through to the AI check
 * (fail open). Standalone markers (RSTn, TEM) carry no length field,
 * but they only appear inside scan data, which we never reach: SOS
 * (0xFFDA) and EOI (0xFFD9) stop the scan first.
 */
function jpegDimensions(buf: Uint8Array): { w: number; h: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 4 <= buf.length) {
    // Skip 0xFF fill bytes, then read the marker byte.
    while (off < buf.length && buf[off] === 0xff) off++;
    if (off >= buf.length) return null;
    const marker = buf[off];
    if (marker === 0xd9 || marker === 0xda) return null;
    if (off + 3 >= buf.length) return null;
    const len = (buf[off + 1] << 8) | buf[off + 2];
    if (len < 2) return null;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (off + 8 >= buf.length) return null;
      const h = (buf[off + 4] << 8) | buf[off + 5];
      const w = (buf[off + 6] << 8) | buf[off + 7];
      return { w, h };
    }
    off += 1 + len;
  }
  return null;
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const fileUrl = String(body?.file_url || "").trim();
    const leaderName = String(body?.leader_name || "").trim();
    if (!fileUrl || !leaderName) {
      return json({ error: "file_url and leader_name are required." }, 400);
    }
    let url: URL;
    try {
      url = new URL(fileUrl);
    } catch {
      return json({ error: "file_url is not a valid URL." }, 400);
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return json({ error: "file_url must be http(s)." }, 400);
    }
    const key = Deno.env.get("OPENAI_API_KEY") || "";
    if (!key) {
      return json(
        { error: "AI portrait review is not configured yet (no API key on the server)." },
        503,
      );
    }
    // Fetch the image ourselves (the client passes a Storage public URL
    // or a Commons file URL) and send it to gpt-4o as base64, so the
    // review does not depend on the AI provider being able to reach
    // the host directly.
    const imgRes = await fetch(fileUrl, { headers: { "User-Agent": "OpinionWall-PortraitReview/1.0" } });
    if (!imgRes.ok) {
      return json({ error: "Could not fetch the portrait image." }, 502);
    }
    const contentType = (imgRes.headers.get("content-type") || "").split(";")[0].trim();
    if (contentType && !contentType.startsWith("image/")) {
      return json({ error: "file_url did not return an image." }, 400);
    }
    const buf = await imgRes.arrayBuffer();
    // 5MB is the upload limit; refuse anything far larger rather than
    // paying to send it to the vision model.
    if (buf.byteLength > 10 * 1024 * 1024) {
      return json({ error: "Portrait image is too large to review." }, 400);
    }
    // FIXED SIZE (Li, 2026-12-06 22:11): exactly 1200 x 1600 px.
    // A parseable JPEG of the wrong size fails here, before any AI
    // call. An unparseable file falls through to the AI check.
    const dims = jpegDimensions(new Uint8Array(buf));
    if (dims && (dims.w !== 1200 || dims.h !== 1600)) {
      return json({
        pass: false,
        reasons: [`Portrait must be exactly 1200 × 1600 px (this file is ${dims.w} × ${dims.h}).`],
      });
    }
    const dataUrl = `data:${contentType || "image/jpeg"};base64,${toBase64(buf)}`;
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: REVIEW_SYSTEM },
          {
            role: "user",
            content: [
              { type: "text", text: `Leader: ${leaderName}. Review the portrait below.` },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
        temperature: 0,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) return json({ error: "AI provider failed." }, 502);
    const out = await res.json();
    const content = (out.choices?.[0]?.message?.content || "").trim();
    if (!content) return json({ error: "Empty AI response." }, 502);
    let d: { pass?: boolean; reasons?: string[] };
    try {
      d = JSON.parse(content);
    } catch {
      // Unparseable answer: fail open — the owner makes the final call.
      return json({ pass: true, reasons: ["AI review inconclusive; owner review applies."] });
    }
    if (typeof d.pass !== "boolean") {
      return json({ pass: true, reasons: ["AI review inconclusive; owner review applies."] });
    }
    const reasons = Array.isArray(d.reasons)
      ? d.reasons.filter((r) => typeof r === "string").map((r) => r.slice(0, 200))
      : [];
    return json({ pass: d.pass, reasons: d.pass ? [] : reasons });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
