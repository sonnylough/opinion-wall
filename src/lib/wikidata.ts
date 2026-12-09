// Opinion Wall — shared Wikidata helpers (client-side).
// Used by /submit (verify a name / link) and /admin (approve-and-add
// preview + direct add). One rule governs every Chinese name here
// (Li, 2026-12-07 — ENG->CHN): a Chinese name comes ONLY from the
// Wikidata zh label or the zh Wikipedia article title. NEVER guess
// characters from pinyin — "Xinwei" could be 新 / 信 / 欣, and a
// guessed character is a 错别字. If Wikidata has no zh label, the
// caller shows the English name and a "no Chinese name" note.

import { LEADERS } from "@/data/leaders";

export type WikiCountry = { code: string; en: string; zh: string; continent: string };

export type FigureDetails = {
  qid: string;
  nameEn: string;
  /** Wikidata zh label, or null when Wikidata has none (never guessed). */
  nameZh: string | null;
  /** P18 image filename on Wikimedia Commons, or null when Wikidata
   * has none. Commons hosts only freely licensed media, so a P18
   * value is a copyright-free photo by construction (Li, 2026-12-09:
   * imported leaders showed no photo even when a free Commons photo
   * existed, because the import never fetched P18). */
  photoFile: string | null;
  country: WikiCountry | null;
  roleEn: string;
  roleZh: string;
  descriptionEn: string;
  descriptionZh: string;
  isHuman: boolean;
  /** True when P31 is absent entirely (sparse item) — NOT the same as
   * "not a person". Only a present P31 without Q5 proves non-human.
   * (Li, 2026-12-07 — Yao Huaming, Dalian mayor: no enwiki article,
   * no P31, no P27, no P39.) */
  p31Present: boolean;
  /** True when P31 is absent, so human-ness is unknown, not disproven. */
  humanUnknown: boolean;
};

async function fetchJson(url: string) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Wikipedia/Wikidata request failed (${res.status})`);
  return res.json();
}

/** English name -> URL slug: lowercase, spaces to '-', nothing else. */
export function slugify(nameEn: string): string {
  const s = (nameEn || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "figure";
}

const CONTINENT_QIDS: Record<string, string> = {
  Q48: "Asia",
  Q46: "Europe",
  Q15: "Africa",
  Q49: "North America",
  Q18: "South America",
  Q538: "Oceania",
  Q51: "Antarctica",
};

type ClaimValue = { mainsnak?: { datavalue?: { value?: { id?: string } | string } } };

function claimIds(claims: Record<string, unknown>, prop: string): string[] {
  const list = (claims[prop] as ClaimValue[] | undefined) || [];
  return list
    .map((c) => c.mainsnak?.datavalue?.value)
    .filter((v): v is { id: string } => typeof v === "object" && !!v && typeof (v as { id?: unknown }).id === "string")
    .map((v) => v.id);
}

/** Language subdomain of a pasted Wikipedia URL, e.g. "zh" for
 * zh.wikipedia.org. Defaults to "en" for bare names / other inputs.
 * (Li, 2026-12-07 — figures without an English article, e.g. Dalian
 * mayor Yao Huaming, must resolve through their own language edition.) */
export function wikiLangFromUrl(value: string): string {
  const m = value.match(/([a-z]{2,3}(?:-[a-z]+)?)\.wikipedia\.org\/wiki\//i)?.[1];
  return (m || "en").toLowerCase();
}

/** Does the text look like CJK (Chinese/Japanese/Korean)? Used to pick
 * the first search language for a plain name. */
export function looksCjk(value: string): boolean {
  return /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/.test(value);
}

/**
 * Resolve a Wikipedia article title to its Wikidata QID through that
 * edition (not English-only): REST summary first, Action-API
 * wikibase_item fallback — Wang Xinwei, 2026-12-07. */
export async function resolveWikiTitleToQid(
  lang: string,
  title: string,
): Promise<{ qid?: string; name?: string; wikiUrl?: string; error?: string }> {
  try {
    const summary = await fetchJson(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    );
    if (summary.type === "disambiguation") {
      return { error: "That Wikipedia page is a disambiguation page — please paste the link of the specific person." };
    }
    let qid = summary.pageprops?.wikibase_item || "";
    if (!qid) {
      const q = await fetchJson(
        `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(title)}&prop=pageprops&ppprop=wikibase_item&origin=*`,
      );
      const pages = (q?.query?.pages || {}) as Record<string, { pageprops?: { wikibase_item?: string } }>;
      const first = Object.values(pages)[0];
      qid = first?.pageprops?.wikibase_item || "";
    }
    if (!qid) return { error: "Could not find a Wikidata entry for this figure." };
    return {
      qid,
      name: summary.title || title,
      wikiUrl: summary.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    };
  } catch (e) {
    return { error: `Could not reach Wikipedia / Wikidata right now (${String(e)}). Please try again in a moment.` };
  }
}
export async function resolveInputToQid(
  value: string,
): Promise<{ data?: { name: string; wikiUrl: string; qid: string }; error?: string }> {
  const v = value.trim();
  const wikiTitle = v.match(/wikipedia\.org\/wiki\/([^?#]+)/i)?.[1];
  const qidInUrl = v.match(/wikidata\.org\/wiki\/(Q\d+)/i)?.[1] || (v.match(/^Q\d+$/) ? v : null);
  try {
    let qid = qidInUrl || "";
    let name = v;
    let wikiUrl = "";
    if (wikiTitle) {
      const title = decodeURIComponent(wikiTitle.replace(/_/g, " "));
      const lang = wikiLangFromUrl(v);
      const r = await resolveWikiTitleToQid(lang, title);
      if (r.error || !r.qid) return { error: r.error || "Could not find a Wikidata entry for this figure." };
      qid = r.qid;
      name = r.name || title;
      wikiUrl = r.wikiUrl || "";
    } else if (qid) {
      wikiUrl = `https://www.wikidata.org/wiki/${qid}`;
    } else {
      // Plain name: search Wikidata in the input's likely language
      // first (CJK input -> zh, otherwise en), then the other
      // language — a figure with no English label is still findable.
      const langs = looksCjk(v) ? ["zh", "en"] : ["en", "zh"];
      let hit: { id?: string; label?: string } | undefined;
      for (const lang of langs) {
        const search = await fetchJson(
          `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(v)}&language=${lang}&type=item&limit=5&format=json&origin=*`,
        );
        hit = (search.search || [])[0];
        if (hit) break;
      }
      if (!hit) return { error: "No matching figure found on Wikidata. Check the spelling, or paste a Wikipedia link." };
      qid = hit.id as string;
      name = (hit.label as string) || v;
      wikiUrl = `https://www.wikidata.org/wiki/${qid}`;
    }
    if (!qid) return { error: "Could not find a Wikidata entry for this figure." };
    return { data: { name, wikiUrl, qid } };
  } catch (e) {
    return { error: `Could not reach Wikipedia / Wikidata right now (${String(e)}). Please try again in a moment.` };
  }
}

/**
 * Full figure details for one QID: English + Chinese names, country
 * (P27 -> P297 ISO, mapped to the static roster's country data when
 * the ISO is in the roster, else Wikidata labels + P30 continent),
 * current role (P39 position labels, falling back to the Wikidata
 * description), and the Q5 human check.
 */
export async function resolveFigureDetails(
  qid: string,
): Promise<{ data?: FigureDetails; error?: string }> {
  try {
    const entityRes = await fetchJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
    const entity = entityRes?.entities?.[qid] as
      | {
          labels?: Record<string, { value?: string }>;
          descriptions?: Record<string, { value?: string }>;
          claims?: Record<string, unknown>;
        }
      | undefined;
    if (!entity) return { error: "Could not find a Wikidata entry for this figure." };
    const claims = entity.claims || {};
    const p31 = claimIds(claims, "P31");
    const p31Present = p31.length > 0;
    const isHuman = p31.includes("Q5");
    // Missing P31 is unknown, not "not a person" — sparse items
    // (Yao Huaming: no P31 at all) must reach human review, not a
    // hard rejection. Only a present P31 without Q5 proves non-human.
    const nameEn = entity.labels?.en?.value || "";
    const nameZh = entity.labels?.zh?.value || null;
    const descriptionEn = entity.descriptions?.en?.value || "";
    const descriptionZh = entity.descriptions?.zh?.value || "";
    // Photo: P18 image filename on Wikimedia Commons (freely
    // licensed by construction). Null when Wikidata has none — the
    // leader then shows initials until an AI portrait is uploaded.
    const p18 = (claims.P18 as { mainsnak?: { datavalue?: { value?: string } } }[] | undefined) || [];
    const photoFile = p18[0]?.mainsnak?.datavalue?.value || null;

    // Country: P27 citizenship -> that entity's P297 ISO code.
    let country: WikiCountry | null = null;
    const countryQids = claimIds(claims, "P27");
    if (countryQids.length > 0) {
      const cRes = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${countryQids.join("|")}&props=labels|claims&languages=en|zh&format=json&origin=*`,
      );
      for (const cq of countryQids) {
        const cEnt = cRes?.entities?.[cq] as
          | { labels?: Record<string, { value?: string }>; claims?: Record<string, unknown> }
          | undefined;
        if (!cEnt) continue;
        const p297 = (cEnt.claims?.P297 as { mainsnak?: { datavalue?: { value?: string } } }[] | undefined) || [];
        const iso = p297[0]?.mainsnak?.datavalue?.value || "";
        if (!iso) continue;
        // Roster first: the static directory's country data is the
        // source of truth for countryEn / countryZh / continent.
        const roster = LEADERS.find((l) => l.countryCode === iso);
        if (roster) {
          country = { code: iso, en: roster.countryEn, zh: roster.countryZh, continent: roster.continent };
        } else {
          const p30 = claimIds(cEnt.claims || {}, "P30");
          const continent = (p30.length > 0 && CONTINENT_QIDS[p30[0]]) || "";
          if (!continent) continue;
          country = {
            code: iso,
            en: cEnt.labels?.en?.value || iso,
            zh: cEnt.labels?.zh?.value || cEnt.labels?.en?.value || iso,
            continent,
          };
        }
        break;
      }
    }

    // Role: P39 current position labels; description as fallback.
    let roleEn = descriptionEn;
    let roleZh = descriptionZh || descriptionEn;
    const p39 = claimIds(claims, "P39");
    if (p39.length > 0) {
      const pRes = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${p39[0]}&props=labels&languages=en|zh&format=json&origin=*`,
      );
      const pEnt = pRes?.entities?.[p39[0]] as { labels?: Record<string, { value?: string }> } | undefined;
      if (pEnt?.labels?.en?.value) {
        roleEn = pEnt.labels.en.value;
        roleZh = pEnt.labels.zh?.value || roleEn;
      }
    }

    return {
      data: { qid, nameEn, nameZh, photoFile, country, roleEn, roleZh, descriptionEn, descriptionZh, isHuman, p31Present, humanUnknown: !p31Present },
    };
  } catch (e) {
    return { error: `Could not reach Wikipedia / Wikidata right now (${String(e)}). Please try again in a moment.` };
  }
}
