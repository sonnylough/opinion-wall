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
// when it passes).
//
// AUTO-APPROVE (Li, 2026-12-07): when the caller passes a
// suggestion_id AND the AI check passes AND the dimension gate
// passes, the function approves the portrait itself with service-role
// writes — replicating approve_portrait's effects directly (set
// leaders.photo_url / photo_license / photo_contributor, set the
// suggestion approved, award +10 points, write an admin_activity
// row) — and returns { pass: true, auto_approved: true, slug }.
// The owner never has to click Approve for a clear portrait. On AI
// fail / uncertain / unavailable, or when the dimension gate fails,
// the suggestion stays pending for the owner (fail-safe to human).
// An INCONCLUSIVE AI answer (unparseable JSON) never auto-approves —
// it returns pass: true with auto_approved: false and an auto_note,
// so the owner still reviews it.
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
// Called from the browser (owner only, and from the upload page after
// a successful suggest) via
// supabase.functions.invoke("review-portrait",
//   { body: { file_url, leader_name, suggestion_id? } }).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    // suggestion_id (optional): when present AND the checks pass, the
    // portrait is auto-approved server-side (Li, 2026-12-07). The
    // caller passes the id it got back from suggest_portrait.
    const suggestionId = String(body?.suggestion_id || "").trim() || null;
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
    // SECURITY (Li, 2026-12-07 — stability/security requirement):
    // when a suggestion id is given, the reviewed file MUST be that
    // suggestion's own photo_file, and the likeness check must use
    // the suggestion's leader. Otherwise a caller could get a good
    // image reviewed and a different (bad) file auto-approved. Fail
    // fast before any AI call. Without a service key the match cannot
    // be checked here; autoApprove fail-safes to auto_approved:
    // false below.
    let promptName = leaderName;
    if (suggestionId) {
      const svcUrl = Deno.env.get("SUPABASE_URL") || "";
      const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      if (svcUrl && svcKey) {
        const svc = createClient(svcUrl, svcKey);
        const { data: sugg } = await svc
          .from("portrait_suggestions")
          .select("id, leader_id, photo_file, status")
          .eq("id", suggestionId)
          .maybeSingle();
        if (!sugg || sugg.status !== "pending") {
          return json({ pass: false, reasons: ["Suggestion not found or already reviewed."], auto_approved: false });
        }
        if (sugg.photo_file !== fileUrl) {
          return json({ pass: false, reasons: ["The reviewed file does not match the suggestion."], auto_approved: false });
        }
        const { data: ldr } = await svc
          .from("leaders")
          .select("name_en")
          .eq("id", sugg.leader_id)
          .maybeSingle();
        if (!ldr) {
          return json({ pass: false, reasons: ["Leader not found."], auto_approved: false });
        }
        promptName = ldr.name_en;
      }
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
              { type: "text", text: `Leader: ${promptName}. Review the portrait below.` },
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
      // Unparseable answer: fail open for the OWNER's call, but NEVER
      // auto-approve an inconclusive review — the owner still reviews it.
      return json({
        pass: true,
        reasons: ["AI review inconclusive; owner review applies."],
        auto_approved: false,
        auto_note: "AI review inconclusive; owner review applies.",
      });
    }
    if (typeof d.pass !== "boolean") {
      return json({
        pass: true,
        reasons: ["AI review inconclusive; owner review applies."],
        auto_approved: false,
        auto_note: "AI review inconclusive; owner review applies.",
      });
    }
    const reasons = Array.isArray(d.reasons)
      ? d.reasons.filter((r) => typeof r === "string").map((r) => r.slice(0, 200))
      : [];
    if (!d.pass) return json({ pass: false, reasons, auto_approved: false });
    // PASS — auto-approve when a suggestion id was given (Li,
    // 2026-12-07). Without one (owner's manual AI check with no
    // suggestion in hand) the owner still approves in /admin.
    if (!suggestionId) return json({ pass: true, reasons: [] });
    return json(await autoApprove(suggestionId, fileUrl));
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

/**
 * Auto-approve a pending portrait suggestion (Li, 2026-12-07).
 * Replicates approve_portrait's effects directly with service-role
 * writes — do NOT call the approve_portrait RPC, it requires an
 * owner uid and this function runs as the service role. Returns the
 * { pass, reasons, auto_approved, auto_note?, slug? } tail of the
 * response. Any failure leaves the suggestion pending (fail-safe to
 * human) with auto_note saying why.
 */
async function autoApprove(suggestionId: string, fileUrl: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return {
      pass: true,
      reasons: [],
      auto_approved: false,
      auto_note: "Auto-approval is not configured on the server.",
    };
  }
  const supabase = createClient(supabaseUrl, serviceKey);
  const { data: sugg } = await supabase
    .from("portrait_suggestions")
    .select("id, leader_id, photo_file, license, suggested_by, status")
    .eq("id", suggestionId)
    .maybeSingle();
  if (!sugg || sugg.status !== "pending") {
    return {
      pass: true,
      reasons: [],
      auto_approved: false,
      auto_note: "Suggestion not found or already reviewed.",
    };
  }
  // Defense in depth: the reviewed file must still be this
  // suggestion's own photo_file (also checked in the handler before
  // the AI call).
  if (sugg.photo_file !== fileUrl) {
    return {
      pass: true,
      reasons: [],
      auto_approved: false,
      auto_note: "The reviewed file does not match the suggestion.",
    };
  }
  const { data: leader } = await supabase
    .from("leaders")
    .select("slug, name_en")
    .eq("id", sugg.leader_id)
    .maybeSingle();
  if (!leader) {
    return {
      pass: true,
      reasons: [],
      auto_approved: false,
      auto_note: "Leader not found.",
    };
  }
  const { data: acc } = await supabase
    .from("accounts")
    .select("display_name")
    .eq("id", sugg.suggested_by)
    .maybeSingle();
  const { error: approveErr } = await supabase
    .from("portrait_suggestions")
    .update({ status: "approved" })
    .eq("id", suggestionId)
    .eq("status", "pending");
  if (approveErr) {
    return {
      pass: true,
      reasons: [],
      auto_approved: false,
      auto_note: "Could not mark the suggestion approved.",
    };
  }
  await supabase
    .from("leaders")
    .update({
      photo_url: sugg.photo_file,
      photo_license: sugg.license,
      photo_contributor: acc?.display_name || null,
    })
    .eq("id", sugg.leader_id);
  // +10 points — same effects as award_points('portrait', 10):
  // contribution_events row + accounts points/xp. RPC first, direct
  // writes only if the RPC call fails.
  const { error: awardErr } = await supabase.rpc("award_points", {
    p_account_id: sugg.suggested_by,
    p_kind: "portrait",
    p_points: 10,
    p_reason_id: null,
    p_note: "Portrait approved (PD/CC0/CC BY/AI-generated)",
  });
  if (awardErr) {
    await supabase.from("contribution_events").insert({
      account_id: sugg.suggested_by,
      kind: "portrait",
      points: 10,
      reason_id: null,
      note: "Portrait approved (PD/CC0/CC BY/AI-generated)",
    });
    const { data: acc0 } = await supabase
      .from("accounts")
      .select("points, xp")
      .eq("id", sugg.suggested_by)
      .maybeSingle();
    await supabase
      .from("accounts")
      .update({ points: (acc0?.points ?? 0) + 10, xp: (acc0?.xp ?? 0) + 10 })
      .eq("id", sugg.suggested_by);
  }
  await supabase.from("admin_activity").insert({
    kind: "portrait_approved",
    actor: "auto",
    summary: `Auto-approved portrait: ${leader.name_en} (${leader.slug})`,
    target_type: "leader",
    target_slug: leader.slug,
  });
  return { pass: true, reasons: [], auto_approved: true, slug: leader.slug };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
