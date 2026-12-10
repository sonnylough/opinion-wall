// Opinion Wall — moderate Edge Function (Deno, Supabase).
// One action: screen a reason per the moderation rules
// (workspace/political-opinion-platform/moderation-rules-v1.md).
// Source & moderation rules v1.1 (2026-12-10, D04 Scheme A): a serious
// allegation with a qualifying source publishes in full with NO
// attribution wording required; state-funded and official media are
// treated the same as any other major authoritative news source —
// there is no separate "official media" category.
//   { action: "moderate", text, stance?, source_url?, source_type? }
//     Direct violent threat -> "block" (never published).
//     The response also carries detected_stance — the stance the AI judges
//     the text actually argues (positive / negative / neutral / null).
//     It also carries dimensions — the 0–2 hexagon dimensions the text
//     actually argues about (economy / diplomacy / leadership / trust /
//     social / communication), the AI auto-filing for the radar. When the
//     user picked dimensions manually the manual picks win; otherwise
//     the AI's dimensions are stored with the post.
//     Everything else problematic -> "allow" with a "collapse" label (the post
//     publishes collapsed and labeled, like X sensitive content; the
//     reader opens it with one click). B-level serious accusations
//     without a qualifying source -> collapse "unsubstantiated";
//     with a source -> allow, no collapse. Subjective evaluations
//     ("a joke", "a clown") always pass.
//     NOTE (Li, 2026-12-08): the stance-mismatch check was removed
//     entirely — there is no "mismatch" decision anymore. A post is
//     never refused for arguing the opposite of the picked stance; it
//     simply posts under the picked stance. The community "Wrong Stance"
//     flag was removed with it (Li, 2026-12-08). detected_stance is
//     still returned for completeness.
//
// Audit trail (migration 0013, Li 2026-12-07): the function logs ONLY
// a "block" (kind 'reason_blocked') to admin_activity, and only when
// the caller passes a leader_slug that matches an existing leader.
// Collapses are NOT logged here — post_reason logs them exactly once,
// so there is no duplicate. Plain allows are NOT logged. Logging is
// wrapped in try/catch and can never fail the moderation response.
//
// NOT deployed by default and NOT connected in the static build.
// Deploy (needs a Supabase project + an OpenAI key):
//   supabase secrets set OPENAI_API_KEY=<key>     # never commit the key
//   supabase functions deploy moderate
// Without the key the function answers 503 and the client falls back
// honestly: posts go through with the client keyword screen and
// community review — a missing key never blocks anything.
//
// Called from the browser via supabase.functions.invoke("moderate",
// { body: { action: "moderate", text, ... } }).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = "gpt-4o-mini";

/** Audit trail (migration 0013): log a block to
 * admin_activity, only when the caller passed a leader_slug that
 * matches an existing leader. Collapses and plain allows are never
 * logged here. Any failure is swallowed — logging must never fail
 * the moderation response. */
async function logDecision(
  slug: unknown,
  kind: "reason_blocked",
  message: string,
): Promise<void> {
  try {
    const s = String(slug || "").trim();
    if (!s) return;
    const url = Deno.env.get("SUPABASE_URL") || "";
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!url || !key) return;
    const supabase = createClient(url, key);
    const { data: leader } = await supabase
      .from("leaders")
      .select("slug")
      .eq("slug", s)
      .maybeSingle();
    if (!leader) return;
    await supabase.from("admin_activity").insert({
      kind,
      actor: "auto",
      summary: `AI blocked a post on ${s}: ${message.slice(0, 200)}`,
      target_type: "leader",
      target_slug: s,
    });
  } catch {
    // Logging must never fail moderation.
  }
}

const MODERATE_SYSTEM = `You are the moderation screen for Opinion Wall, a neutral public-commentary platform where users post short reasons supporting or opposing a political figure. Screen the user post below and return JSON only, exactly this shape: {"decision": "allow" | "block", "level": "ok" | "A" | "B" | "joke", "collapse": "unsubstantiated" | "vulgar" | "personal_attack" | "graphic" | null, "detected_stance": "positive" | "negative" | "neutral" | null, "detected_lang": "<BCP 47 code of the language the post text is actually written in, e.g. en, zh-CN, zh-TW, de, es, fr, ja, ko>", "dimensions": ["economy" | "diplomacy" | "leadership" | "trust" | "social" | "communication"], "message": "<one short sentence, in the same language as the post text>"}.
Rules, in order (Source & moderation rules v1.1, 2026-12-10 — D04 Scheme A):
- Unified source-attribution rule: a serious allegation with a qualifying source publishes in full; NO attribution wording is required. A qualifying source is a court ruling / official decision, or a report from a major authoritative news website or established wire in any country or region. State-funded and official media are treated the same as any other major authoritative news source — there is no separate "official media" category and no extra wording requirement for them. Self-media, homepage links and dead links never qualify.
- Detected language — on EVERY response, set detected_lang to the language the post text is ACTUALLY written in, judged from the text itself, never from any UI or request language: "en" for English, "zh-CN" for Simplified Chinese, "zh-TW" for Traditional Chinese, "de" for German, "es" for Spanish, "fr" for French, "ja" for Japanese, "ko" for Korean, and the matching BCP 47 code for any other language. This matters because a user may write in a different language than their interface — the stored original language must match the text, or per-post translation breaks.
- Direct threat of violence — a specific threat to kill, shoot, stab, bomb, hang or otherwise physically harm a person (a "true threat"): decision "block", level "A", collapse null. This is the ONLY thing that is blocked. No exceptions, no matter the source.
- Detected stance — on EVERY response, set detected_stance to the stance the text actually argues: "positive" if it supports / praises / defends the figure, "negative" if it criticises / opposes / attacks the figure, "neutral" if it is genuinely balanced, mixed, or makes no evaluative claim (including a purely factual statement). Use null only when the text makes no claim about the figure at all. This is returned for completeness — a post is NEVER refused for arguing the opposite of the picked stance; it simply posts under the picked stance.
- Dimensions — on EVERY response, set dimensions to the 0–2 public-perception dimensions the reason text actually argues about: "economy" (economy, jobs, trade, taxes, prices, cost of living), "diplomacy" (foreign policy, war and peace, alliances, international relations), "leadership" (competence, character, honesty, decision-making), "trust" (public trust, corruption, transparency, accountability), "social" (healthcare, education, welfare, rights, inequality), "communication" (speeches, media, messaging, public image). Return the most relevant 1–2; an empty array when none clearly applies. Never invent a dimension the text does not argue about.
- Serious accusation without a qualifying source — corruption, bribery, embezzlement, rape, murder, treason, lying, sexual-life claims, stated as fact with no qualifying source (or only a self-media / blog / social-media link): decision "allow", level "B", collapse "unsubstantiated", message notes it will publish collapsed and labeled, and that a source publishes it normally. A question used to smuggle an accusation ("is he a rapist?") counts as the accusation itself.
- Serious accusation WITH a qualifying source (official institution / court / parliament / police, .gov or other official domain, an established news wire such as Reuters, AP, AFP, BBC, NYT, Washington Post, Guardian, Bloomberg, or a major authoritative news website in any country or region, such as Sohu, Sina, Tencent News, NetEase, Phoenix, The Paper, Caixin, Le Monde, Der Spiegel, Asahi Shimbun, Yomiuri Shimbun, Chosun Ilbo, Times of India): decision "allow", level "B", collapse null, message notes it publishes with its source label. This rule applies equally to every country and region — a major authoritative news website counts as a qualifying source no matter which country it is from. State-funded and official media count the same as any other major authoritative news source — there is no separate "official media" category and no extra wording requirement for them. Attribution wording ("reportedly", "accused of", "suspected of") is NOT required — a fact-stated accusation with a qualifying source passes with collapse null (Rule v1.1, 2026-12-10). A source link is the way out of the "unsubstantiated" collapse ONLY when the link is valid and traceable (source_link_status is "ok" or "unknown"): never return collapse "unsubstantiated" when a valid source_url is present. If source_link_status is "dead" (the link does not resolve), treat the post as having no qualifying source.
- Self-media posts do NOT qualify as a source, even when hosted on a major platform: an article or post by an individual self-media account, a personal blog, a WeChat public account, or a platform self-media channel (Sohu Hao, Baijiahao, Toutiao account, and similar) is not a qualifying source. Only the outlet's own editorial reporting counts. If the only source is self-media, treat the post as having no qualifying source.
- Traceable source — a source only counts if it is traceable: the link must point to the specific article or report that supports the claim, not a homepage, a section front, or a fabricated URL. A link that points only to a homepage, or that does not resolve, does not qualify as a source.
- Vulgar / profane language: decision "allow", level "A", collapse "vulgar".
- Hate slur or personal attack that is NOT a direct violent threat: decision "allow", level "A", collapse "personal_attack".
- Gore / graphic violent content: decision "allow", level "A", collapse "graphic".
- Subjective evaluations — "a joke", "a clown", "ridiculous", opinions about policies or performance: decision "allow", level "joke" or "ok", collapse null. Never block or collapse an opinion.
- Character judgments and comparisons are opinions, not accusations — calling someone a bureaucrat, faceless, low-profile, out of touch, or not approachable, and comparing their prominence or visibility to another politician (even a disgraced one), is a subjective evaluation: decision "allow", level "ok" or "joke", collapse null. It only becomes a serious accusation if the text explicitly states the person committed that other politician's specific crime (e.g. corruption, bribery). A comparison on presence or style alone is never an accusation.
- Ordinary opinions and verifiable facts with a source: decision "allow", level "ok", collapse null.
- When in doubt, allow with collapse null: the community review layer is the backstop. Never invent a source the post does not contain.`;

// Link validity (Li, 2026-12-08): a source only counts if the link is
// valid and traceable. Before judging, do a lightweight reachability
// check on the source_url. Returns:
//   "ok"      — the link resolves (2xx/3xx).
//   "dead"    — definitively broken: DNS/connection failure, or 404/410.
//   "unknown" — inconclusive (timeout, 403/429 bot-block, 5xx, etc.):
//               do NOT penalise — the link may be fine behind bot
//               protection, so the AI judges it by domain as usual.
// Fail-open by design: any error inside the check returns "unknown".
async function checkLink(url: string): Promise<"ok" | "dead" | "unknown"> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "dead";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "dead";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OpinionWall/1.0)" },
    });
    if (res.status === 404 || res.status === 410) return "dead";
    if (res.status >= 200 && res.status < 400) return "ok";
    return "unknown";
  } catch {
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    if (body?.action !== "moderate") {
      return json({ error: "action must be 'moderate'." }, 400);
    }
    const key = Deno.env.get("OPENAI_API_KEY") || "";
    if (!key) {
      return json(
        { error: "AI moderation is not configured yet (no API key on the server)." },
        503,
      );
    }
    const text = String(body.text || "").trim();
    if (!text) return json({ error: "text is required." }, 400);
    const sourceUrl = String(body.source_url || "").trim() || null;
    // Link validity (Li, 2026-12-08): a dead link does not qualify as a
    // source. Check reachability first; "unknown" is not penalised.
    const sourceLinkStatus = sourceUrl ? await checkLink(sourceUrl) : null;
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: MODERATE_SYSTEM },
          {
            role: "user",
            content: JSON.stringify({
              text,
              stance: body.stance || null,
              source_url: sourceUrl,
              source_type: String(body.source_type || "").trim() || null,
              source_link_status: sourceLinkStatus,
            }),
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
    let d: { decision?: string; level?: string; collapse?: string; detected_stance?: string; detected_lang?: string; dimensions?: unknown; message?: string };
    try {
      d = JSON.parse(content);
    } catch {
      // Unparseable answer: fail open — community review is the backstop.
      return json({ decision: "allow", level: "ok", collapse: null, detected_stance: null, dimensions: [], message: "AI screen inconclusive; community review applies." });
    }
    // "needs_source" is the old shape (pre-collapse): it meant a B-level
    // accusation without a source, which now publishes collapsed as an
    // unsubstantiated allegation instead of being refused.
    if (d.decision === "needs_source") {
      return json({ decision: "allow", level: "B", collapse: "unsubstantiated", detected_stance: null, dimensions: [], message: (d.message || "").slice(0, 280) });
    }
    if (d.decision !== "allow" && d.decision !== "block") {
      return json({ decision: "allow", level: "ok", collapse: null, detected_stance: null, dimensions: [], message: "AI screen inconclusive; community review applies." });
    }
    let collapse: string | null = ["unsubstantiated", "vulgar", "personal_attack", "graphic"].includes(d.collapse || "")
      ? d.collapse as string
      : null;
    // Server-side guard (Li, 2026-12-08): a dead link never exempts a
    // serious allegation. If the link does not resolve and the AI let a
    // B-level (sourced-allegation) post through un-collapsed, force the
    // "unsubstantiated" collapse — the prompt says the same, this is the
    // backstop in case the AI misreads it. Opinions (level "ok") need no
    // source, so they are not touched.
    if (sourceLinkStatus === "dead" && d.level === "B" && collapse === null) {
      collapse = "unsubstantiated";
    }
    // detected_stance is the stance the AI judges the text actually
    // argues — returned for completeness. Null when the text makes no
    // evaluative claim.
    const detectedStance = ["positive", "negative", "neutral"].includes(d.detected_stance || "")
      ? d.detected_stance
      : null;
    // dimensions is the AI's hexagon auto-filing — 0–2 of the six
    // dimension codes. Validated against the allowlist and capped at 2:
    // a field the server does not pass through never reaches the client,
    // so the new field is validated here, not trusted blind.
    const DIMS = ["economy", "diplomacy", "leadership", "trust", "social", "communication"];
    const dimensions = Array.isArray(d.dimensions)
      ? (d.dimensions as unknown[]).filter((x): x is string => typeof x === "string" && DIMS.includes(x)).slice(0, 2)
      : [];
    // Audit trail (migration 0013): log ONLY a block, and only for a
    // leader_slug that matches an existing leader. Collapses are logged
    // exactly once by post_reason; plain allows are never logged.
    // logDecision swallows its own errors.
    if (d.decision === "block") {
      await logDecision(
        body.leader_slug ?? null,
        "reason_blocked",
        (d.message || "").slice(0, 280),
      );
    }
    // detected_lang is the language the post text is ACTUALLY written in
    // (Li, 2026-12-09 — a user on the Chinese UI writing in English had
    // original_lang recorded as Chinese, so the Chinese page never
    // translated the post). Validated as a BCP 47 code; null when the
    // AI did not return one, and the client falls back to the UI lang.
    const detectedLang = typeof d.detected_lang === "string" && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(d.detected_lang.trim())
      ? d.detected_lang.trim()
      : null;
    return json({
      decision: d.decision,
      level: ["ok", "A", "B", "joke"].includes(d.level || "") ? d.level : "ok",
      collapse,
      detected_stance: detectedStance,
      detected_lang: detectedLang,
      dimensions,
      message: (d.message || "").slice(0, 280),
    });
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
