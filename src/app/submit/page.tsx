// Opinion Wall — Submit Figure.
// Logged-in users submit a name or Wikipedia link. The figure is
// verified live against the public Wikipedia / Wikidata APIs (no key
// needed): the page must exist, the Wikidata item must be a human
// (instance of Q5), and the QID must not already be nominated or in the
// directory. Country / role are filled back from Wikidata by the owner
// review step. No local image upload — never; portraits come from
// Wikimedia Commons (public domain / CC0 / CC BY) only.
// The nomination is stored in figure_nominations (pending review).
// New accounts: max 3 nominations per day; 5 valid nominations certify
// you as a Contributor and lift the cap. Valid nominations earn +20.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp, countryName } from "@/lib/store";
import { autoReviewNomination } from "@/lib/supabase";
import { LEADERS, subdivisionOf, subdivName } from "@/data/leaders";
import { FlagImg } from "@/components/Avatar";

type WikiCheck = { name: string; wikiUrl: string; qid: string };

async function fetchJson(url: string) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Wikipedia/Wikidata request failed (${res.status})`);
  return res.json();
}

/** Verify a name / link against Wikipedia + Wikidata. Returns null + error text on failure.
 * When lockedCountry is set (nominating from a country's page), the figure
 * must belong to that country: their Wikidata country of citizenship
 * (P27) must resolve to that ISO code (via the country's own P297),
 * otherwise the nomination is rejected — the country is locked.
 * When lockedState is set (nominating from a state's page, e.g. California,
 * Li 2026-12-07), the figure must be American (P27 -> US) AND their
 * English Wikipedia article must have a category naming the state
 * (e.g. "Governors of California"); otherwise the nomination is rejected
 * — the state is locked. A figure with no English article cannot be
 * verified for the state and is rejected from the locked flow (they can
 * still be nominated from the header Submit Figure, without a lock). */
async function verifyFigure(value: string, lockedCountry: string | null, lockedState: { code: string; name: string } | null, t: (k: "submitCountryMismatch" | "submitNoCountry" | "submitStateMismatch") => string): Promise<{ data?: WikiCheck; error?: string }> {
  const v = value.trim();
  const wikiTitle = v.match(/wikipedia\.org\/wiki\/([^?#]+)/i)?.[1];
  const qidInUrl = v.match(/wikidata\.org\/wiki\/(Q\d+)/i)?.[1] || (v.match(/^Q\d+$/) ? v : null);
  try {
    let qid = qidInUrl || "";
    let name = v;
    let wikiUrl = "";
    if (wikiTitle) {
      const title = decodeURIComponent(wikiTitle.replace(/_/g, " "));
      const summary = await fetchJson(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      );
      if (summary.type === "disambiguation") return { error: "That Wikipedia page is a disambiguation page — please paste the link of the specific person." };
      qid = summary.pageprops?.wikibase_item || "";
      // Fallback (Li, 2026-12-07 — Wang Xinwei): the REST summary returns
      // pageprops: null for some real articles even though they have a
      // Wikidata item, which made verification fail with "Could not find
      // a Wikidata entry". Ask the Action API for the wikibase_item
      // directly before giving up.
      if (!qid) {
        const q = await fetchJson(
          `https://en.wikipedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(title)}&prop=pageprops&ppprop=wikibase_item&origin=*`,
        );
        const pages = (q?.query?.pages || {}) as Record<string, { pageprops?: { wikibase_item?: string } }>;
        const first = Object.values(pages)[0];
        qid = first?.pageprops?.wikibase_item || "";
      }
      name = summary.title || title;
      wikiUrl = summary.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`;
    } else if (qid) {
      wikiUrl = `https://www.wikidata.org/wiki/${qid}`;
    } else {
      // Plain name: search Wikidata, take the best human match.
      const search = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(v)}&language=en&type=item&limit=5&format=json&origin=*`,
      );
      const hit = (search.search || [])[0];
      if (!hit) return { error: "No matching figure found on Wikidata. Check the spelling, or paste a Wikipedia link." };
      qid = hit.id as string;
      name = (hit.label as string) || v;
      wikiUrl = `https://www.wikidata.org/wiki/${qid}`;
    }
    if (!qid) return { error: "Could not find a Wikidata entry for this figure." };
    // Must be a human (instance of Q5).
    const entity = await fetchJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
    const claims = entity?.entities?.[qid]?.claims || {};
    const p31 = (claims.P31 || []).map((c: { mainsnak?: { datavalue?: { value?: { id?: string } } } }) => c.mainsnak?.datavalue?.value?.id);
    if (!p31.includes("Q5")) {
      return { error: "That Wikidata entry is not a person. Please nominate a real human figure." };
    }
    const label = entity.entities[qid]?.labels?.en?.value as string | undefined;
    if (label) name = label;
    // Country lock (Muse version rule): nominating from a country's page
    // files the figure under that country — reject anyone who does not
    // belong to it, and anyone whose country cannot be determined.
    const countryToCheck = lockedCountry || (lockedState ? "US" : null);
    if (countryToCheck) {
      const countryQids = (claims.P27 || [])
        .map((c: { mainsnak?: { datavalue?: { value?: { id?: string } } } }) => c.mainsnak?.datavalue?.value?.id)
        .filter((x: string | undefined): x is string => Boolean(x));
      if (countryQids.length === 0) return { error: t("submitNoCountry") };
      const iso = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${countryQids.join("|")}&props=claims&format=json&origin=*`,
      );
      const ok = countryQids.some((cq: string) => {
        const p297 = (iso?.entities?.[cq]?.claims?.P297 || []) as { mainsnak?: { datavalue?: { value?: string } } }[];
        return p297.some((c) => c.mainsnak?.datavalue?.value === countryToCheck);
      });
      if (!ok) return { error: lockedCountry ? t("submitCountryMismatch") : t("submitStateMismatch").replace("{name}", lockedState!.name) };
    }
    // State lock (Li, 2026-12-07): nominating from a state's page files
    // the figure under that state — their English Wikipedia article must
    // have a category naming the state.
    if (lockedState) {
      const enTitle = entity?.entities?.[qid]?.sitelinks?.enwiki?.title as string | undefined;
      let belongs = false;
      if (enTitle) {
        const cats = await fetchJson(
          `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=categories&titles=${encodeURIComponent(enTitle)}&cllimit=500&origin=*`,
        );
        const pages = (cats?.query?.pages || {}) as Record<string, { categories?: { title?: string }[] }>;
        const titles = Object.values(pages).flatMap((p) => (p.categories || []).map((c) => c.title || ""));
        // "Washington" must not match "Washington, D.C." categories.
        belongs = titles.some((ct) => {
          if (!ct.toLowerCase().includes(lockedState.name.toLowerCase())) return false;
          if (lockedState.name === "Washington" && /d\.c\.|district of columbia/i.test(ct)) return false;
          return true;
        });
      }
      if (!belongs) return { error: t("submitStateMismatch").replace("{name}", lockedState.name) };
    }
    if (!wikiUrl) wikiUrl = `https://www.wikidata.org/wiki/${qid}`;
    return { data: { name, wikiUrl, qid } };
  } catch (e) {
    return { error: `Could not reach Wikipedia / Wikidata right now (${String(e)}). Please try again in a moment.` };
  }
}

export default function SubmitPage() {
  const { t, lang, user, submitNominationTo, backendConfigured } = useApp();
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<WikiCheck | null>(null);
  // Country lock from the homepage nominate card (?country=CN): the
  // nomination will be filed under this country (Muse version).
  const [lockedCountry, setLockedCountry] = useState<string | null>(null);
  // State lock from the homepage nominate card on a state page
  // (?state=us-ca, Li 2026-12-07): filed under this state.
  const [lockedState, setLockedState] = useState<{ code: string; name: string } | null>(null);
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("country");
    if (c && /^[A-Z]{2}$/.test(c) && LEADERS.some((l) => l.countryCode === c)) setLockedCountry(c);
    const s = new URLSearchParams(window.location.search).get("state");
    if (s && /^us-[a-z]{2}$/.test(s) && LEADERS.some((l) => subdivisionOf(l)?.code === s)) {
      setLockedState({ code: s, name: subdivName(s) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lockedLeader = lockedCountry ? LEADERS.find((l) => l.countryCode === lockedCountry) : undefined;

  const submit = async () => {
    setMsg("");
    if (value.trim().length < 2) { setMsg("Enter a name or a Wikipedia link."); return; }
    if (value.trim().startsWith("http") && !/wikipedia\.org|wikidata\.org/i.test(value)) {
      setMsg("Please paste a Wikipedia / Wikidata link, or just a name — no other links.");
      return;
    }
    if (!backendConfigured) {
      setMsg("Backend is not configured yet, so nominations cannot be saved. The site owner needs to connect Supabase first — nothing was submitted.");
      return;
    }
    setBusy(true);
    const check = await verifyFigure(value, lockedCountry, lockedState, t);
    if (check.error || !check.data) { setMsg(check.error || "Verification failed."); setBusy(false); return; }
    setChecked(check.data);
    const checkedData = check.data;
    const res = await submitNominationTo(checkedData.name, checkedData.wikiUrl, checkedData.qid);
    setBusy(false);
    if (res.error) { setMsg(res.error); return; }
    // Auto-review (Li, 2026-12-07): clear cases are approved AND
    // added to the directory automatically; anything ambiguous stays
    // pending for the owner. Fire-and-forget — if the function is
    // slow or unavailable, the nomination still counts as submitted
    // and the owner reviews it in /admin. Only overwrite the message
    // when the auto-review answers quickly.
    setMsg(`Submitted for review: ${checkedData.name} (${checkedData.qid}). Valid nominations earn +20 points; 5 valid nominations certify you as a Contributor.`);
    setValue("");
    if (res.id) {
      void autoReviewNomination(res.id, checkedData.qid).then((auto) => {
        if (auto.unavailable || !auto.auto || !auto.slug) return;
        setMsg(`Added to the directory: ${checkedData.name} — ${auto.slug}. You earned +20 points.`);
        setValue("");
      });
    }
  };

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "24px 16px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}{t("submitFigure")}
      </div>
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "28px 28px 24px" }}>
        <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", textAlign: "center", fontSize: 30, margin: "0 0 12px" }}>{t("submitFigure")}</h1>
        <p style={{ color: "#4b5563", fontSize: 14, lineHeight: 1.6, margin: "0 0 20px" }}>{t("submitDesc")}</p>
        {lockedCountry && lockedLeader && (
          <p style={{ margin: "0 0 16px", display: "flex", alignItems: "center", gap: 6, background: "#f3f4f6", borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 700, width: "fit-content" }}>
            {t("submitCountryNote")}
            <FlagImg code={lockedCountry} width={20} height={15} alt={countryName(lockedLeader, lang)} />
            {countryName(lockedLeader, lang)}
          </p>
        )}
        {lockedState && !lockedCountry && (
          <p style={{ margin: "0 0 16px", display: "flex", alignItems: "center", gap: 6, background: "#f3f4f6", borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 700, width: "fit-content" }}>
            {t("submitCountryNote")}
            <FlagImg code={lockedState.code} width={20} height={15} alt={lockedState.name} />
            {lockedState.name}
          </p>
        )}
        {!user && (
          <div style={{ background: "#f3f4f6", borderRadius: 8, padding: 16, textAlign: "center" }}>
            <p style={{ fontSize: 14, color: "#374151", margin: "0 0 12px" }}>{t("submitLoginOnly")}</p>
            <Link href="/login" style={{ display: "inline-block", padding: "10px 22px", borderRadius: 999, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>{t("logInSignUp")}</Link>
          </div>
        )}
        {user && (
          <>
            <p style={{ fontSize: 13, color: "#374151" }}>
              {user.certified
                ? "You are a Certified Contributor ★ — no daily nomination limit."
                : `Daily limit: 3 nominations per day (you have ${Math.min(5, user.nominations)}/5 valid nominations toward certification).`}
            </p>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Name or https://en.wikipedia.org/wiki/…"
              style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15 }}
            />
            <button
              onClick={() => void submit()}
              disabled={busy}
              style={{ marginTop: 12, padding: "12px 20px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer" }}
            >
              {busy ? "Checking Wikipedia / Wikidata…" : t("submit")}
            </button>
            {checked && (
              <p style={{ marginTop: 12, fontSize: 14 }}>
                Verified: <a href={checked.wikiUrl} target="_blank" rel="noopener noreferrer">{checked.name}</a> · {checked.qid}
              </p>
            )}
            {msg && <p style={{ marginTop: 12, fontSize: 14 }}>{msg}</p>}
          </>
        )}
      </div>
    </div>
  );
}
