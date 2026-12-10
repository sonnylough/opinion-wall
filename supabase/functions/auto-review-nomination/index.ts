// Opinion Wall — auto-review-nomination Edge Function (Deno, Supabase).
// Automated approval for nominations (Li, 2026-12-07): clear cases
// pass automatically, ambiguous / failed cases stay pending with a
// note saying why, and the owner reviews only those. NEVER auto-reject
// — a failure always means human review in /admin.
//
// Triggered client-side right after a successful submit (the submit
// page calls it with the nomination id + QID). The function re-verifies
// EVERYTHING server-side with the service-role key, so client input is
// untrusted and irrelevant.
//
// Steps:
//   (a) Fetch the nomination row; if it is not pending, stop.
//   (b) Fetch Wikidata EntityData for the QID and require ALL of:
//       - P31 present and includes Q5 (human); a missing P31 holds
//         for human review, it never auto-approves (Yao Huaming,
//         Li 2026-12-07)
//       - an English label (no English name -> the slug would be
//         "figure" -> hold for the owner to supply one in /admin)
//       - P27 country resolves to an ISO code present in the leaders
//         table (validated against the distinct country_code values)
//       - a current position: P39 present AND an AI check
//         (gpt-4o-mini, same style as the moderate function) confirming
//         the figure is a real public political figure currently
//         holding office
//       - a zh label (never guess Chinese names from pinyin — if no zh
//         label, do NOT auto-approve)
//   (c) Duplicate check: no leader with the same wikidata_id or slug,
//       and no other non-rejected nomination with the same QID.
//   (d) If ALL pass: insert the leader (same fields as add_leader,
//       admin_added = true) + mark the nomination approved + award
//       +20 points and update the certified count (replicating
//       review_nomination's effects with direct service-role writes)
//       + write an admin_activity row + return
//       { ok: true, auto: true, slug }.
//   (e) If ANY check fails or the AI is unavailable: leave the
//       nomination pending, write the reason into figure_nominations.
//       auto_note, write an activity row noting it needs human review,
//       return { ok: true, auto: false, reason }.
//
// Deploy (the owner pastes index.ts in the Dashboard editor — the
// Supabase CLI rejects this project's ref, so no CLI deployment):
//   supabase secrets set OPENAI_API_KEY=<key>     # never commit the key
// Without the key the AI check is unavailable, so every nomination
// stays pending for the owner — a missing key never blocks a submit.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = "gpt-4o-mini";

const OFFICE_SYSTEM = `You are the office check for Opinion Wall, a public directory of political figures. A user nominated the person below. Return JSON only, exactly this shape: {"current_office": true | false, "reason": "<one short sentence, in English>"}.
Set current_office to true ONLY when you are confident the person is a real public political figure who CURRENTLY holds public office (elected, appointed, or de facto head of a state / government / legislature / major city). A former office holder, a candidate who has not won, a private citizen, a fictional character, or anyone you cannot verify as currently in office gets false. When in doubt, say false — a human reviews it. Never invent an office the person does not hold.`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function slugify(nameEn: string): string {
  return (
    nameEn
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "figure"
  );
}

type ClaimValue = { mainsnak?: { datavalue?: { value?: { id?: string } | string } } };

function claimIds(claims: Record<string, unknown>, prop: string): string[] {
  const list = (claims[prop] as ClaimValue[] | undefined) || [];
  return list
    .map((c) => c.mainsnak?.datavalue?.value)
    .filter((v): v is { id: string } => typeof v === "object" && !!v && typeof (v as { id?: unknown }).id === "string")
    .map((v) => v.id);
}

// --- Current-position picking (P39 + P580/P582) ---
// Duplicated from src/lib/wikidata.ts (this Edge Function is
// standalone Deno and cannot import it) — keep the two in sync.
// Li, 2026-12-09, Grace Meng bug: the old code took p39[0], her
// 2009-2012 NY Assembly seat, and inserted it as role_en/role_zh.
type PositionClaim = { id: string; start: string; end: string };

type P39ClaimRaw = {
  rank?: string;
  mainsnak?: { datavalue?: { value?: { id?: string } } };
  qualifiers?: Record<string, { datavalue?: { value?: { time?: string } } }[]>;
};

function positionClaims(claims: Record<string, unknown>): PositionClaim[] {
  const list = (claims.P39 as P39ClaimRaw[] | undefined) || [];
  const out: PositionClaim[] = [];
  for (const c of list) {
    if (c.rank === "deprecated") continue;
    const id = c.mainsnak?.datavalue?.value?.id;
    if (!id) continue;
    const time = (prop: string): string => {
      const q = c.qualifiers?.[prop]?.[0]?.datavalue?.value?.time;
      return typeof q === "string" ? q : "";
    };
    out.push({ id, start: time("P580"), end: time("P582") });
  }
  return out;
}

function dedupePositions(positions: PositionClaim[]): PositionClaim[] {
  const byId = new Map<string, PositionClaim>();
  for (const p of positions) {
    const prev = byId.get(p.id);
    if (!prev) {
      byId.set(p.id, { ...p });
      continue;
    }
    byId.set(p.id, {
      id: p.id,
      start: p.start > prev.start ? p.start : prev.start,
      end: !prev.end || !p.end ? "" : p.end > prev.end ? p.end : prev.end,
    });
  }
  return [...byId.values()];
}

const OFFICE_KEYWORDS = [
  "president", "prime minister", "governor", "lieutenant governor",
  "mayor", "senator", "representative", "minister", "secretary",
  "speaker", "chair", "premier", "chancellor", "ambassador",
  "judge", "justice", "chief", "leader", "director",
  "commissioner", "attorney general", "sheriff",
];

function isOfficeRole(labelEn: string): boolean {
  const l = (labelEn || "").toLowerCase();
  return OFFICE_KEYWORDS.some((k) => l.includes(k));
}

/** Prefer a position with no P582 end date (still held); among those,
 * prefer a named office over a bare "member of ..." membership, then
 * the latest P580 start. With no open-ended position, take the latest
 * P582 end date. Null when there is no P39 at all. */
function pickCurrentPositionId(
  positions: PositionClaim[],
  labelsEn: Map<string, string>,
): string | null {
  if (positions.length === 0) return null;
  const byOfficeThenStart = (a: PositionClaim, b: PositionClaim): number => {
    const ao = isOfficeRole(labelsEn.get(a.id) || "") ? 1 : 0;
    const bo = isOfficeRole(labelsEn.get(b.id) || "") ? 1 : 0;
    if (ao !== bo) return bo - ao;
    if (a.start !== b.start) return a.start < b.start ? 1 : -1;
    return 0;
  };
  const current = positions.filter((p) => !p.end);
  if (current.length > 0) return [...current].sort(byOfficeThenStart)[0].id;
  const ended = [...positions].sort((a, b) => {
    if (a.end !== b.end) return a.end < b.end ? 1 : -1;
    return byOfficeThenStart(a, b);
  });
  return ended[0].id;
}

async function fetchJson(url: string) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Wikidata request failed (${res.status})`);
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const nominationId = String(body?.nomination_id || "").trim();
    const qid = String(body?.wikidata_id || "").trim();
    if (!nominationId || !/^Q\d+$/.test(qid)) {
      return json({ error: "nomination_id and a valid wikidata_id are required." }, 400);
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceKey) {
      // Fail-safe to human: without the service key nothing can be
      // verified or written, so the nomination simply stays pending.
      return json({ ok: true, auto: false, reason: "Auto-review is not configured on the server." });
    }
    const supabase = createClient(supabaseUrl, serviceKey);

    // (a) The nomination row — must still be pending.
    const { data: nom, error: nomErr } = await supabase
      .from("figure_nominations")
      .select("id, name, wikidata_id, status, submitter")
      .eq("id", nominationId)
      .maybeSingle();
    if (nomErr || !nom) return json({ error: "Nomination not found." }, 404);
    if (nom.status !== "pending") {
      return json({ ok: true, auto: false, reason: "Nomination was already reviewed." });
    }
    if (nom.wikidata_id && nom.wikidata_id !== qid) {
      return json({ ok: true, auto: false, reason: "Wikidata ID does not match the nomination." });
    }

    const hold = async (reason: string) => {
      // (e) Never auto-reject: leave pending, note why, log it.
      await supabase.from("figure_nominations").update({ auto_note: reason }).eq("id", nominationId);
      await supabase.from("admin_activity").insert({
        kind: "nomination_needs_review",
        actor: "auto",
        summary: `Auto-review held for human review: ${nom.name} — ${reason}`,
        target_type: "nomination",
        target_slug: null,
      });
      return json({ ok: true, auto: false, reason });
    };

    // (b) Wikidata EntityData.
    let entity: {
      labels?: Record<string, { value?: string }>;
      descriptions?: Record<string, { value?: string }>;
      claims?: Record<string, unknown>;
    };
    try {
      const entityRes = await fetchJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
      entity = entityRes?.entities?.[qid];
      if (!entity) return await hold("Could not find a Wikidata entry for this figure.");
    } catch {
      return await hold("Could not reach Wikidata right now.");
    }
    const claims = entity.claims || {};
    const nameEn = entity.labels?.en?.value || nom.name || "";
    const nameZh = entity.labels?.zh?.value || null;
    const descriptionEn = entity.descriptions?.en?.value || "";
    // Photo: P18 Commons filename (freely licensed by construction).
    // Without this, auto-approved leaders were created with no photo
    // even when Commons had one (Li, 2026-12-09). Null = initials
    // until an AI portrait is uploaded.
    const p18 = (claims.P18 as { mainsnak?: { datavalue?: { value?: string } } }[] | undefined) || [];
    const photoFile = p18[0]?.mainsnak?.datavalue?.value || null;

    // P31: only a PRESENT P31 without Q5 proves "not a person". A
    // missing P31 (sparse item, e.g. Yao Huaming Q141442663) is
    // unknown — hold for the owner, with a reason that says so.
    const p31 = claimIds(claims, "P31");
    if (p31.length > 0 && !p31.includes("Q5")) {
      return await hold("Wikidata says this is not a person (P31 is not human).");
    }
    if (p31.length === 0) {
      return await hold("Wikidata has no type info for this figure (P31 missing) — needs human review.");
    }
    // No English name, no safe slug: slugify() would produce
    // "figure". Never auto-approve a sparse figure — the owner
    // supplies the English name in /admin.
    if (!entity.labels?.en?.value || slugify(nameEn) === "figure") {
      return await hold("No English name on Wikidata — the owner needs to supply one in /admin.");
    }
    // Chinese name (ENG->CHN rule, Li 2026-12-07): only from the
    // Wikidata zh label. Never guess from pinyin — if there is no zh
    // label, do NOT auto-approve.
    if (!nameZh) {
      return await hold("No Chinese name on Wikidata.");
    }

    // Country: P27 citizenship -> that entity's P297 ISO code, which
    // must be a country_code already in the leaders table.
    const countryQids = claimIds(claims, "P27");
    if (countryQids.length === 0) {
      return await hold("No country of citizenship on Wikidata (P27).");
    }
    const { data: roster } = await supabase
      .from("leaders")
      .select("country_code, country_en, country_zh, continent");
    const byCode = new Map<string, { en: string; zh: string; continent: string }>();
    for (const r of roster || []) {
      if (r.country_code && !byCode.has(r.country_code)) {
        byCode.set(r.country_code, { en: r.country_en, zh: r.country_zh, continent: r.continent });
      }
    }
    let country: { code: string; en: string; zh: string; continent: string } | null = null;
    try {
      const cRes = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${countryQids.join("|")}&props=claims&languages=en&format=json&origin=*`,
      );
      for (const cq of countryQids) {
        const cEnt = cRes?.entities?.[cq] as { claims?: Record<string, unknown> } | undefined;
        if (!cEnt) continue;
        const p297 = (cEnt.claims?.P297 as { mainsnak?: { datavalue?: { value?: string } } }[] | undefined) || [];
        const iso = p297[0]?.mainsnak?.datavalue?.value || "";
        const match = iso && byCode.get(iso);
        if (match) {
          country = { code: iso, en: match.en, zh: match.zh, continent: match.continent };
          break;
        }
      }
    } catch {
      return await hold("Could not reach Wikidata right now.");
    }
    if (!country) {
      return await hold("Country could not be matched to the directory.");
    }

    // Current position: P39 present + AI confirms currently in office.
    // The role label comes from the CURRENT position (P580/P582 dates),
    // not p39[0] — p39[0] is the oldest claim on record (Grace Meng:
    // her 2009-2012 NY Assembly seat, Li 2026-12-09).
    const p39 = claimIds(claims, "P39");
    if (p39.length === 0) {
      return await hold("No current position on Wikidata (P39).");
    }
    let roleEn = descriptionEn;
    let roleZh = descriptionEn;
    try {
      const positions = dedupePositions(positionClaims(claims));
      const ids = [...new Set(positions.map((p) => p.id))];
      const pRes = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=labels&languages=en|zh&format=json&origin=*`,
      );
      const labelMap = new Map<string, { en?: string; zh?: string }>();
      for (const pid of ids) {
        const pEnt = pRes?.entities?.[pid] as { labels?: Record<string, { value?: string }> } | undefined;
        if (pEnt?.labels?.en?.value) {
          labelMap.set(pid, { en: pEnt.labels.en.value, zh: pEnt.labels.zh?.value });
        }
      }
      const labelsEn = new Map([...labelMap].map(([k, v]) => [k, v.en || ""] as [string, string]));
      const chosen = pickCurrentPositionId(positions, labelsEn);
      const chosenLabels = chosen ? labelMap.get(chosen) : undefined;
      if (chosenLabels?.en) {
        roleEn = chosenLabels.en;
        roleZh = chosenLabels.zh || roleEn;
      }
    } catch {
      // Role labels are nice-to-have; the AI office check below is
      // the gate, and the description is the fallback role.
    }
    const key = Deno.env.get("OPENAI_API_KEY") || "";
    if (!key) {
      return await hold("AI check unavailable (no API key on the server).");
    }
    let inOffice = false;
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: OFFICE_SYSTEM },
            {
              role: "user",
              content: `Person: ${nameEn} (Wikidata ${qid}). Wikidata description: "${descriptionEn}". Claimed current position: "${roleEn}". Is this person a real public political figure currently holding office?`,
            },
          ],
          temperature: 0,
          response_format: { type: "json_object" },
        }),
      });
      if (!res.ok) return await hold("AI check unavailable (provider failed).");
      const out = await res.json();
      const content = (out.choices?.[0]?.message?.content || "").trim();
      let d: { current_office?: boolean; reason?: string };
      try {
        d = JSON.parse(content);
      } catch {
        return await hold("AI check inconclusive.");
      }
      if (typeof d.current_office !== "boolean") return await hold("AI check inconclusive.");
      inOffice = d.current_office;
      if (!inOffice) {
        return await hold(d.reason || "AI could not confirm this person currently holds office.");
      }
    } catch {
      return await hold("AI check unavailable.");
    }

    // (c) Duplicate check: same wikidata_id, same slug, or another
    // non-rejected nomination with the same QID.
    const slug = slugify(nameEn);
    const { data: dupLeader } = await supabase
      .from("leaders")
      .select("slug")
      .or(`wikidata_id.eq.${qid},slug.eq.${slug}`)
      .maybeSingle();
    if (dupLeader) return await hold("Already in the directory.");
    const { data: dupNom } = await supabase
      .from("figure_nominations")
      .select("id")
      .eq("wikidata_id", qid)
      .neq("status", "rejected")
      .neq("id", nominationId)
      .maybeSingle();
    if (dupNom) return await hold("Another nomination for this figure is already pending or approved.");

    // (d) ALL pass: insert the leader + approve + award points.
    // Same fields as the add_leader RPC (migration 0012). The P18
    // Commons photo goes in photo_url so the leader shows a real
    // photo at once (migration 0021 extends add_leader the same way).
    const { error: insertErr } = await supabase.from("leaders").insert({
      slug,
      wikidata_id: qid,
      name_en: nameEn,
      name_zh: nameZh,
      country_code: country.code,
      country_en: country.en,
      country_zh: country.zh,
      continent: country.continent,
      role_en: roleEn,
      role_zh: roleZh,
      photo_url: photoFile,
      photo_license: photoFile ? "Wikimedia Commons" : null,
      org: country.continent === "Global" || country.continent === "Regional",
      admin_added: true,
    });
    if (insertErr) {
      // A concurrent add (owner or another auto-review) can race us
      // here — that is a duplicate, not a failure: human review.
      return await hold(insertErr.message.includes("duplicate") ? "Already in the directory." : `Could not add to the directory: ${insertErr.message}`);
    }
    const { error: approveErr } = await supabase
      .from("figure_nominations")
      .update({ status: "approved", auto_note: null })
      .eq("id", nominationId)
      .eq("status", "pending");
    if (approveErr) {
      return await hold("Could not mark the nomination approved.");
    }
    // Replicate review_nomination's effects (schema.sql): +20 points
    // (contribution_events + accounts points/xp), nominations +1,
    // certified at 5 valid nominations. award_points is SECURITY
    // DEFINER and callable with the service key; the direct writes
    // below run ONLY if the RPC call fails.
    const submitter = nom.submitter as string | null;
    if (submitter) {
      const { error: awardErr } = await supabase.rpc("award_points", {
        p_account_id: submitter,
        p_kind: "nomination",
        p_points: 20,
        p_reason_id: null,
        p_note: "Valid nomination approved",
      });
      if (awardErr) {
        await supabase.from("contribution_events").insert({
          account_id: submitter,
          kind: "nomination",
          points: 20,
          reason_id: null,
          note: "Valid nomination approved",
        });
        const { data: acc0 } = await supabase
          .from("accounts")
          .select("points, xp")
          .eq("id", submitter)
          .maybeSingle();
        await supabase
          .from("accounts")
          .update({ points: (acc0?.points ?? 0) + 20, xp: (acc0?.xp ?? 0) + 20 })
          .eq("id", submitter);
      }
      const { data: acc } = await supabase
        .from("accounts")
        .select("nominations")
        .eq("id", submitter)
        .maybeSingle();
      const valid = (acc?.nominations ?? 0) + 1;
      await supabase
        .from("accounts")
        .update({ nominations: valid, certified: valid >= 5 })
        .eq("id", submitter);
    }
    await supabase.from("admin_activity").insert({
      kind: "nomination_approved",
      actor: "auto",
      summary: `Auto-approved and added: ${nameEn} (${slug})`,
      target_type: "leader",
      target_slug: slug,
    });
    return json({ ok: true, auto: true, slug });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
