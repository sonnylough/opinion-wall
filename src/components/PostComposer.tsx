// Opinion Wall — post composer.
// One black POST button for everyone (Li, 2026-12-06, rounds 11-12).
// Gating (Li, 2026-12-06): the button stays GREY and disabled until
// every required item is complete — a stance must be picked (no
// default), the reason must be >= 10 chars, the rules box must be
// checked; anonymous users must also watch the 15s ad. A live
// checklist under the button names each missing item. A source link
// is NOT a required item (Li, 2026-12-06 — collapse, not block): a
// serious allegation without a source still publishes, collapsed and
// labeled as an unsubstantiated allegation; a small gentle hint under
// the source field says so and notes that a source publishes it
// normally. Simple comments need no source.
// - LOGGED IN: direct post, no ad. Limits: 1000 chars, or 4000 for
//   Pro / supporter members.
// - ANONYMOUS: an orange "Watch the ad — post anonymously" button
//   opens the corner ad player AND starts a server ad-watch session;
//   the server issues a one-time token (2 min TTL) when the 15s end.
//   The post RPC verifies that token server-side.
//   Without a configured backend the ad still plays for preview, but
//   submitting says plainly that the backend is not configured — no
//   fake post is ever created.
//   Under the buttons (anonymous only): "Login and you won't need to
//   watch the 15-second ad to post" + a "Sign up now" link to /signup.
// A serious allegation without a source publishes collapsed and
// labeled as an unsubstantiated allegation (Li, 2026-12-06 — collapse,
// not block); attaching a source publishes it normally.
// Honest limits (no backend columns for them): the display name is
// device-local (shown on this device's own posts only, see
// lib/device.ts); the source type and related dimensions are captured
// in-session and shown on the just-posted card, but are NOT stored in
// the database — persisting them needs a reasons-table migration.

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Leader } from "@/data/leaders";
import { useApp } from "@/lib/store";
import { ADS_DISABLED } from "@/lib/supabase";
import { getDisplayName } from "@/lib/device";
import { collapseFor } from "@/lib/moderation";
import AdPlayer, { AdKind, pickAd, preloadAds } from "./AdPlayer";
import { RADAR_DIMS, DIM_KEY } from "./RadarChart";
import StanceIcon from "./StanceIcon";

export type SourceType = "" | "official" | "wire" | "media" | "court" | "other";

// Source-type keys (D04-A, Li 2026-12-10): no separate "official media"
// category and no attribution wording requirement — a qualifying source
// publishes in full. Types: "official" = government / public institution,
// "wire" = news wire (AP / Reuters / AFP), "media" = established news
// outlet (state-funded media count the same as any other major source),
// "court" = court ruling / official decision, "other" = any other source
// with a link. The labels live in i18n (sourceTypeOfficial / Wire /
// Media / Court / Other) in all 36 languages.
export function sourceTypeI18nKey(st: SourceType): "sourceTypeNone" | "sourceTypeOfficial" | "sourceTypeWire" | "sourceTypeMedia" | "sourceTypeCourt" | "sourceTypeOther" {
  switch (st) {
    case "official": return "sourceTypeOfficial";
    case "wire": return "sourceTypeWire";
    case "media": return "sourceTypeMedia";
    case "court": return "sourceTypeCourt";
    case "other": return "sourceTypeOther";
    default: return "sourceTypeNone";
  }
}

// Auto-detect the source type from the pasted link (Li, 2026-12-06):
// a media link should be recognised as a media resource automatically,
// not left on "No source attached". Wire services -> "wire"; major news
// outlets -> "media"; government / public institutions (.gov/.mil/.int,
// UN/WHO/World Bank/IMF/EU, national parliaments and ministries) ->
// "official"; court domains -> "court". Anything else / empty -> ""
// (no source); the user can then pick a type manually, incl. "other".
const WIRE_HOSTS = [
  "reuters.com", "apnews.com", "ap.org", "afp.com",
];
const MEDIA_HOSTS = [
  "bbc.com", "bbc.co.uk",
  "nytimes.com", "washingtonpost.com", "wsj.com",
  "theguardian.com", "economist.com", "bloomberg.com", "ft.com",
  "cnn.com", "dw.com", "france24.com", "aljazeera.com",
  "npr.org", "cbsnews.com", "nbcnews.com", "abcnews.go.com",
  "usatoday.com", "thehill.com", "politico.com", "axios.com",
  // Major US outlets missing from the list (Li, 2026-12-09 — pasted
  // NY Post / Fox links did not auto-detect): NY Post, Fox News,
  // Fox Business, MSNBC.
  "nypost.com", "foxnews.com", "foxbusiness.com", "msnbc.com",
  "xinhuanet.com", "people.com.cn", "cctv.com", "cgtn.com",
  "nhk.or.jp", "scmp.com", "straitstimes.com",
  // Major authoritative Chinese commercial news portals (Li, 2026-12-08):
  // Sohu, Sina, Tencent News, NetEase, Phoenix, The Paper, Caixin,
  // China News Service, Global Times. These count as qualifying sources.
  // Self-media posts ON these platforms (individual accounts, blogs,
  // WeChat public accounts, Sohu Hao / Baijiahao / Toutiao accounts)
  // do NOT count — see the moderate function prompt.
  "sohu.com", "sina.com.cn", "news.qq.com", "163.com",
  "ifeng.com", "thepaper.cn", "caixin.com",
  "chinanews.com", "huanqiu.com",
  // Major authoritative news websites in other countries/regions
  // (Li, 2026-12-08): the same source rule applies to every country
  // and region — a major authoritative news site counts no matter
  // which country it is from. France, Germany, Japan, Korea, India,
  // UK, Brazil, and other major national outlets:
  "lemonde.fr", "lefigaro.fr",
  "spiegel.de", "faz.net", "sueddeutsche.de", "zeit.de",
  "asahi.com", "yomiuri.co.jp", "mainichi.jp", "nikkei.com",
  "chosun.com", "joins.com", "hankyung.com",
  "timesofindia.indiatimes.com", "hindustantimes.com", "indianexpress.com",
  "thetimes.co.uk", "telegraph.co.uk",
  "globo.com", "folha.uol.com.br",
];
const OFFICIAL_ORG_HOSTS = [
  "un.org", "who.int", "worldbank.org", "imf.org", "europa.eu",
  "oecd.org", "nato.int", "wto.org", "icc-cpi.int", "icj-cij.org",
];
const OFFICIAL_GOV_HOSTS = [
  "bundestag.de", "bundesregierung.de", "auswaertiges-amt.de",
  "bundespraesident.de", "assemblee-nationale.fr", "senat.fr",
  "elysee.fr", "gouvernement.fr", "gov.uk", "parliament.uk",
];
const COURT_HOSTS = [
  "supremecourt.gov", "uscourts.gov", "courts.gov",
  "courtlistener.com", "law.cornell.edu", "justia.com",
  "findlaw.com", "casetext.com", "uksc.uk",
];
// Redirect wrappers hide the real source: Meta's link shim (l.meta.ai,
// l.facebook.com), Google's redirect (?q=) and similar carry the target
// URL-encoded in a query parameter. Unwrap it (up to 2 levels) and detect
// on the inner URL instead — otherwise a pasted Reuters link copied from
// Facebook/WhatsApp shows up as "l.meta.ai" and detects as nothing.
// Pure shorteners (t.co, bit.ly) don't carry the target in the URL, so
// those genuinely cannot be detected without fetching.
const REDIRECT_HOSTS = ["l.meta.ai", "lm.facebook.com", "l.facebook.com", "www.google.com", "google.com"];
function unwrapRedirect(url: string): string {
  let current = url.trim();
  for (let i = 0; i < 2; i++) {
    let inner = "";
    try {
      const u = new URL(/^https?:\/\//i.test(current) ? current : `https://${current}`);
      const host = u.hostname.toLowerCase().replace(/^www\./, "");
      const isRedirect = REDIRECT_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
      if (!isRedirect) break;
      inner = u.searchParams.get("u") || u.searchParams.get("url") || u.searchParams.get("q") || "";
    } catch {
      break;
    }
    if (!inner) break;
    current = inner;
  }
  return current;
}

export function detectSourceType(url: string): SourceType {
  const v = unwrapRedirect(url);
  if (!v) return "";
  let host = "";
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    host = u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
  const matches = (list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));
  if (matches(COURT_HOSTS) || (host.endsWith(".gov") && host.includes("court"))) return "court";
  if (
    matches(OFFICIAL_ORG_HOSTS) ||
    matches(OFFICIAL_GOV_HOSTS) ||
    host.endsWith(".gov") || host.endsWith(".mil") || host.endsWith(".int")
  ) return "official";
  if (matches(WIRE_HOSTS)) return "wire";
  if (matches(MEDIA_HOSTS)) return "media";
  return "";
}

// Quote-Rebuttal target (Li, 2026-12-06): when set, this composer writes a
// cross-camp rebuttal of that post — the stance is forced to the OPPOSITE
// side and the submission carries rebuttingId, so the new post lands in
// the opposite wall, counts as 1 vote there, and uses the author's
// one-post-per-leader quota.
export type RebuttalTarget = {
  id: string;
  author: string;
  snippet: string;
  stance: "positive" | "negative";
};

export default function PostComposer({ leader, rebutting, onClearRebutting }: {
  leader: Leader;
  rebutting?: RebuttalTarget | null;
  onClearRebutting?: () => void;
}) {
  const { t, user, submitPost, startAdWatch, finishAdWatch, charLimit, backendConfigured, addTagTo } = useApp();
  const [displayName, setDisplayName] = useState("");
  // Load the saved anonymous display name after mount (avoids a
  // server/client hydration mismatch on the input value).
  useEffect(() => { setDisplayName(getDisplayName()); }, []);
  const [text, setText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("");
  const [dims, setDims] = useState<string[]>([]);
  const [needsSource, setNeedsSource] = useState(false);
  // No default stance (Li, 2026-12-06): the user must explicitly pick
  // 👍 Positive or 👎 Negative (except during a rebuttal, where the
  // stance is forced to the opposite camp by the effect below).
  const [stance, setStance] = useState<"positive" | "negative" | null>(null);
  // A rebuttal always crosses camps: force the stance to the opposite of
  // the target post, and re-force it if the target changes.
  useEffect(() => {
    if (rebutting) setStance(rebutting.stance === "positive" ? "negative" : "positive");
  }, [rebutting]);
  const [agreed, setAgreed] = useState(false);
  // Rules summary is collapsed by default (Li feedback, 2026-12-09):
  // the always-visible rules box ate a full screen before the Submit
  // button. The checkbox stays visible; "View rules" toggles the box
  // open. Nothing else in the composer order changes.
  const [showRules, setShowRules] = useState(false);
  // Missing-items checklist is hidden by default (Li feedback,
  // 2026-12-09, item 9): it only appears when the user taps the
  // primary button while required items are incomplete.
  const [showChecklist, setShowChecklist] = useState(false);
  // Source-type picker is hidden once a type was auto-detected from
  // the pasted link (Li feedback, 2026-12-09): the dropdown looked
  // like a required step. "change" reveals it again for manual
  // correction.
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  // Style-tag input inside the composer (Li feedback, 2026-12-09):
  // users expect to add a tag where they post, not only in the
  // separate Style tags box. One line, independent of posting the
  // reason — submitting the tag calls the same addTagTo as Tags.tsx.
  const [tagValue, setTagValue] = useState("");
  const [tagMsg, setTagMsg] = useState("");
  const submitTag = async () => {
    setTagMsg("");
    const err = await addTagTo(leader.slug, tagValue);
    if (err) { setTagMsg(err); return; }
    setTagValue("");
    setTagMsg(t("tagAdded"));
  };
  const [showAd, setShowAd] = useState(false);
  const [adKind, setAdKind] = useState<AdKind>("civio");
  const [unlocked, setUnlocked] = useState(false);
  const [done, setDone] = useState(false);
  // Posting state (Li, 2026-12-07): submitting runs the AI moderation
  // screen + DB insert, which takes seconds — while it runs the POST
  // button shows "Posting…" and is disabled, so the user gets feedback
  // and cannot double-submit. Without this the first click looked dead.
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  // Trojan Horse (Li, 2026-12-06): when the AI refuses a post because
  // the reason clearly argues the opposite of the picked stance, show
  // this panel instead of a plain error — one click switches to the
  // detected stance and resubmits, or the user can rewrite the reason.
  // (Li, 2026-12-08: the stance-mismatch check was removed entirely —
  // there is no mismatch state, panel, or note anymore. A post is never
  // refused for arguing the opposite of the picked stance; it simply
  // posts under the picked stance.)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const watchIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => { preloadAds(); }, []);

  const isMember = !!user;
  const limit = charLimit();
  const overLimit = text.length > limit;

  // Post-button gating (Li, 2026-12-06): the button stays grey and
  // disabled until EVERY required item is complete. A source link is
  // NOT a required item (Li, 2026-12-06 — collapse, not block): a
  // serious allegation without a source still publishes, collapsed
  // and labeled as an unsubstantiated allegation. Attaching a source
  // is the way to publish it normally — see the hint under the source
  // field. A simple comment needs no source at all.
  const screen = collapseFor(text, !!sourceUrl.trim());
  const allegationNoSource = screen.level === "collapse" && screen.collapseLabel === "unsubstantiated";
  const missing: ("stance" | "reason" | "rules" | "ad")[] = [];
  if (stance === null && !rebutting) missing.push("stance");
  if (text.trim().length < 10) missing.push("reason");
  if (!agreed) missing.push("rules");
  if (!isMember && !unlocked && !ADS_DISABLED) missing.push("ad");
  const readyToPost = missing.length === 0;

  const watchAd = async () => {
    setError("");
    // Fail fast (Li, 2026-12-07 — ad unlock flakiness): if the server
    // watch session cannot start, no token can ever be issued for this
    // ad, so playing the 15s video is pointless — the player would
    // show ✓ while Post stays disabled. Tell the user immediately and
    // let them tap Watch again instead of wasting 15s + 10 retries.
    const watchId = await startAdWatch(leader.slug);
    if (!watchId) {
      setError("The ad check couldn't start — please tap Watch the ad again.");
      return;
    }
    watchIdRef.current = watchId;
    setAdKind(pickAd());
    setShowAd(true);
  };

  const onAdFinished = async () => {
    // No watch session (start failed after the player was already
    // showing, e.g. a transient RPC error): no token can arrive, so
    // say so at once instead of burning 10 retries on a null id.
    if (!watchIdRef.current) {
      setError("The ad check didn't complete. Please tap Watch the ad again.");
      return;
    }
    // The server only issues a token once ITS 15s have elapsed, measured
    // from when start_ad_watch ran on the server — which lags the Watch
    // tap by the RPC round-trip. The countdown fires at exactly 15.0s
    // after the tap, so the first issue attempt almost always lands a
    // fraction early and returns null. Retry until a token is in hand
    // and only then unlock. (Before this fix the token was fetched
    // exactly once, so every anonymous post failed with "Please watch
    // the 15-second ad first." while the UI looked unlocked — and the
    // Watch button was gone too, so the user was stuck until reload.)
    let token: string | null = null;
    for (let i = 0; i < 10 && !token; i++) {
      if (i > 0) await new Promise((r) => window.setTimeout(r, 1000));
      token = watchIdRef.current ? await finishAdWatch(watchIdRef.current) : null;
    }
    if (token) {
      tokenRef.current = token;
      setUnlocked(true);
    } else {
      setError("The ad check didn't complete. Please tap Watch the ad again.");
    }
  };

  const toggleDim = (d: string) => {
    setDims((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : prev.length >= 2 ? prev : [...prev, d],
    );
  };

  const sourceTypeLabel = (st: SourceType) => t(sourceTypeI18nKey(st));

  // The single post button posts with the stance in state (picked by the
  // 👍/👎 radio, forced to the opposite camp during a rebuttal) — the
  // button never chooses the stance itself.
  const submitWithStance = async (finalStance: "positive" | "negative") => {
    setError("");
    if (text.trim().length < 10) { setError("Please write at least 10 characters."); return; }
    if (overLimit) { setError(`Posts are limited to ${limit} characters for your account.`); return; }
    if (!agreed) { setError("Please agree to the posting rules first."); return; }
    if (!isMember && !unlocked && !ADS_DISABLED) { setError("Please watch the 15-second ad first."); return; }
    // Defense in depth: if the token is missing even though the ad
    // finished (e.g. the countdown-end fetch raced the server clock),
    // fetch it once more now — by submit time the server has definitely
    // seen 15s. If it is still null, submitPost refuses honestly.
    if (!isMember && !tokenRef.current && watchIdRef.current) {
      tokenRef.current = await finishAdWatch(watchIdRef.current);
    }
    if (!backendConfigured) {
      setError("Backend is not configured yet, so this post cannot be submitted. The site owner needs to connect Supabase first — no post was created.");
      return;
    }
    setPosting(true);
    try {
      const res = await submitPost(
        leader, finalStance, text,
        sourceUrl.trim() || undefined,
        tokenRef.current,
        { displayName: isMember ? undefined : displayName.trim(), sourceType: sourceTypeLabel(sourceType), dims, rebuttingId: rebutting?.id },
      );
      if (res.needsSource) {
        setNeedsSource(true);
        setError(res.error || "This serious accusation needs a cited source. Add a source link below and resubmit — no violation is recorded.");
        return;
      }
      if (!res.ok) { setError(res.error || "Could not post. Please try again."); return; }
      tokenRef.current = null;
      watchIdRef.current = null;
      setText("");
      setSourceUrl("");
      setNeedsSource(false);
      setUnlocked(false);
      setDone(true);
      // A successful rebuttal clears the rebutting context (one rebuttal =
      // one main post; the composer goes back to a plain independent post).
      if (rebutting) onClearRebutting?.();
      window.setTimeout(() => setDone(false), 4000);
    } finally {
      setPosting(false);
    }
  };

  const submit = async () => {
    // Backstop: the button is disabled while the stance is unchosen, so
    // this is normally unreachable — but never submit with a null stance.
    if (stance === null) { setError("Please choose a stance first."); return; }
    await submitWithStance(stance);
  };

  return (
    <section style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginTop: 24, background: "#fff" }}>
      {!isMember && (
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="display-name" style={{ fontSize: 13, fontWeight: 600 }}>{t("displayName")}</label>
          <input
            id="display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t("composerNamePlaceholder")}
            maxLength={40}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, marginTop: 4 }}
          />
          <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>{t("displayNameHint")}</p>
        </div>
      )}

      {rebutting && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "8px 10px", fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            {t("rebuttingLabel").replace("{author}", rebutting.author).replace("{text}", rebutting.snippet)}
          </span>
          <button
            type="button"
            onClick={() => onClearRebutting?.()}
            aria-label={t("cancelRebuttal")}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, color: "#6b7280", padding: 0, lineHeight: 1.4 }}
          >
            ✕
          </button>
        </div>
      )}

      <div role="radiogroup" aria-label="Stance" style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 14, opacity: rebutting ? 0.55 : 1 }}>
        <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: rebutting ? "default" : "pointer", position: "relative" }}>
          <input type="radio" name="stance" checked={stance === "positive"} onChange={() => setStance("positive")} disabled={!!rebutting} style={{ position: "absolute", opacity: 0, width: 0, height: 0 }} />
          <span style={{ lineHeight: 1, opacity: stance === "positive" ? 1 : 0.35, transform: stance === "positive" ? "scale(1.15)" : "none", transition: "opacity .15s, transform .15s", display: "inline-flex" }}><StanceIcon stance="positive" size={48} /></span>
          {t("positive")}
        </label>
        <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: rebutting ? "default" : "pointer", position: "relative" }}>
          <input type="radio" name="stance" checked={stance === "negative"} onChange={() => setStance("negative")} disabled={!!rebutting} style={{ position: "absolute", opacity: 0, width: 0, height: 0 }} />
          <span style={{ lineHeight: 1, opacity: stance === "negative" ? 1 : 0.35, transform: stance === "negative" ? "scale(1.15)" : "none", transition: "opacity .15s, transform .15s", display: "inline-flex" }}><StanceIcon stance="negative" size={48} /></span>
          {t("negative")}
        </label>
      </div>

      {/* The reason label names the camp once a stance is picked —
          "Your POSITIVE reason (Support)" / "Your NEGATIVE reason
          (Oppose)" — and the textarea border is BLACK #111827 in all
          cases (Li, 2026-12-09): a red border reads as an error and
          misleads users into thinking something is wrong. The POST
          button stays BLACK #111827 always (round 12 decision) — it
          does NOT turn green/red. */}
      <label htmlFor="reason-text" style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
        {stance !== null && <StanceIcon stance={stance} size={24} />}
        {stance === null ? t("reasonLabelNeutral") : stance === "positive" ? t("reasonLabelPositiveCamp") : t("reasonLabelNegativeCamp")}
      </label>

      <textarea
        id="reason-text"
        ref={textareaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("reasonExample")}
        rows={4}
        style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: "2px solid #111827", fontSize: 15, resize: "vertical" }}
      />
      {/* Hint + character count, stacked (Li, 2026-12-08 — on mobile the
          old flex row squeezed the hint into a narrow column because the
          nowrap character count took ~300px, so the paragraph wrapped to
          1–2 words per line and ate a whole screen of scrolling. Now the
          hint is a full-width paragraph and the count sits on its own
          line, right-aligned. */}
      <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
        <div>{t("writeAnyLanguage")}</div>
        <div style={{ textAlign: "right", color: overLimit ? "#dc2626" : "#6b7280", marginTop: 2 }}>
          {t("charsLeft").replace("{n}", String(limit - text.length))} · {(isMember ? t("memberLimit") : t("anonLimit")).replace("{n}", String(limit))}
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <label htmlFor="source-url" style={{ fontSize: 13, fontWeight: 600 }}>{t("sourceLink")}</label>
        <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap", alignItems: "center" }}>
          <input
            id="source-url"
            value={sourceUrl}
            onChange={(e) => {
              const v = e.target.value;
              setSourceUrl(v);
              setSourceType(detectSourceType(v));
            }}
            placeholder={t("sourceLinkPlaceholder")}
            type="url"
            style={{ flex: 1, minWidth: 200, padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 }}
          />
          {sourceUrl.trim() !== "" && sourceType !== "" && !showSourcePicker ? (
            <span style={{ fontSize: 13, color: "#15803d", whiteSpace: "nowrap" }}>
              {t("sourceLink")}: {sourceTypeLabel(sourceType)} ✓{" "}
              <button
                type="button"
                onClick={() => setShowSourcePicker(true)}
                style={{ border: "none", background: "none", padding: 0, color: "#2563eb", fontSize: 13, cursor: "pointer", textDecoration: "underline" }}
              >
                {t("sourceTypeChange")}
              </button>
            </span>
          ) : (
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as SourceType)}
              aria-label={t("sourceType")}
              style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, background: "#fff" }}
            >
              <option value="">{t("sourceTypeNone")}</option>
              <option value="official">{t("sourceTypeOfficial")}</option>
              <option value="wire">{t("sourceTypeWire")}</option>
              <option value="media">{t("sourceTypeMedia")}</option>
              <option value="court">{t("sourceTypeCourt")}</option>
              <option value="other">{t("sourceTypeOther")}</option>
            </select>
          )}
        </div>
        {/* Verified-source display note (Li, 2026-12-06): verified sources
            display in full; unsourced serious allegations are collapsed. */}
        <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>{t("sourceDisplayNote")}</p>
        <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>
          <Link href="/legal" style={{ color: "#2563eb" }}>{t("verifiedSources")}</Link>
          {" · "}
          <Link href="/legal" style={{ color: "#2563eb" }}>{t("allowedSources")}</Link>
        </p>
        {needsSource && (
          <p style={{ fontSize: 12, color: "#dc2626", margin: "4px 0 0" }}>
            This serious accusation needs a cited source. Add a source link above and resubmit — no violation is recorded.
          </p>
        )}
        {/* Small gentle hint (Li, 2026-12-06): when the reason makes a
            serious allegation but no source is attached yet, say so in
            small grey/amber text — a nudge, not a red error. The post
            still publishes; without a source it publishes collapsed and
            labeled as an unsubstantiated allegation. The red
            needsSource line above stays for the server-side response. */}
        {!needsSource && allegationNoSource && (
          <p style={{ fontSize: 12, color: "#92400e", margin: "4px 0 0" }}>
            {t("sourceHintGentle")}
          </p>
        )}
        {!needsSource && allegationNoSource && (
          <p style={{ fontSize: 12, color: "#92400e", margin: "2px 0 0" }}>
            {t("sourceCollapseNote")}
          </p>
        )}
      </div>

      <fieldset style={{ border: "1px solid #e5e7eb", borderRadius: 8, marginTop: 12, padding: "10px 12px" }}>
        <legend style={{ fontSize: 13, fontWeight: 600, padding: "0 4px" }}>{t("relatedDims")}</legend>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13 }}>
          {RADAR_DIMS.map((d) => {
            const checked = dims.includes(d);
            const disabled = !checked && dims.length >= 2;
            return (
              <label key={d} style={{ display: "flex", gap: 5, alignItems: "center", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.45 : 1 }}>
                <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggleDim(d)} />
                {t(DIM_KEY[d])}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Style-tag input in the composer (Li feedback, 2026-12-09):
          users expect to add a tag where they post, not only in the
          separate Style tags box below. One compact line, independent
          of posting the reason — it calls the same addTagTo as Tags.tsx. */}
      <div style={{ marginTop: 12 }}>
        <label htmlFor="composer-tag" style={{ fontSize: 13, fontWeight: 600 }}>{t("tagAddLabel")}</label>
        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <input
            id="composer-tag"
            value={tagValue}
            onChange={(e) => setTagValue(e.target.value)}
            placeholder={t("addTagPlaceholder")}
            maxLength={40}
            style={{ flex: 1, minWidth: 0, padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 }}
          />
          <button
            type="button"
            onClick={() => void submitTag()}
            disabled={!tagValue.trim()}
            style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: tagValue.trim() ? "#111827" : "#9ca3af", color: "#fff", fontWeight: 700, cursor: tagValue.trim() ? "pointer" : "not-allowed", fontSize: 14, whiteSpace: "nowrap" }}
          >
            {t("proposeTag")}
          </button>
        </div>
        {tagMsg && <p style={{ fontSize: 12, color: "#374151", margin: "4px 0 0" }}>{tagMsg}</p>}
      </div>

      {showRules && (
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, background: "#f9fafb", padding: "10px 12px", marginTop: 12, fontSize: 13, lineHeight: 1.6 }}>
          <b>{t("rulesSummary")}</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "#374151" }}>
            {[t("rulesItem1"), t("rulesItem2"), t("rulesItem3"), t("rulesItem4"), t("rulesItem5")].map((item, i) => (
              <li key={i} style={{ marginBottom: 4 }}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, cursor: "pointer", flex: 1, minWidth: 200 }}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{t("agreeRules")}</span>
        </label>
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          style={{ border: "none", background: "none", padding: 0, color: "#2563eb", fontSize: 13, cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" }}
        >
          {showRules ? t("rulesHide") : t("rulesView")}
        </button>
      </div>

      {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
      {done && <p style={{ color: "#15803d", fontSize: 13 }}>{t("postedThanks")}</p>}

      {/* ONE primary button (Li feedback, 2026-12-09, item 8): anonymous
          users get a single button that changes by state — orange
          "Watch 15s Ad to Post Anonymously" before the ad (first click
          starts the ad watch), black "Ad Watched — Post Your Opinion"
          after it (click submits). Logged-in users keep the existing
          single Post button. The button stays clickable when items are
          incomplete so a tap reveals the checklist (item 9); the actual
          submit is still gated on stance + reason + rules (+ ad for
          anonymous), and submitWithStance refuses incomplete posts too,
          so nothing can post early. */}
      {isMember || ADS_DISABLED ? (
        <button
          onClick={() => { if (!readyToPost) { setShowChecklist(true); return; } void submit(); }}
          disabled={posting}
          aria-disabled={!readyToPost || posting}
          style={{ display: "block", width: "100%", padding: "12px 10px", borderRadius: 10, border: "none", background: posting ? "#6b7280" : readyToPost ? "#111827" : "#9ca3af", color: "#fff", fontSize: 15, fontWeight: 700, cursor: posting ? "wait" : readyToPost ? "pointer" : "not-allowed", marginTop: 14 }}
        >
          {posting ? t("posting") : stance === null ? t("postNeutral") : stance === "positive" ? t("postPositive") : t("postNegative")}
        </button>
      ) : !unlocked ? (
        <button
          onClick={() => { if (missing.length > 0) setShowChecklist(true); void watchAd(); }}
          disabled={posting}
          style={{ display: "block", width: "100%", padding: "12px 10px", borderRadius: 10, border: "none", background: "#d97706", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", marginTop: 14 }}
        >
          {t("watchAdToPostBtn")}
        </button>
      ) : (
        <button
          onClick={() => { if (!readyToPost) { setShowChecklist(true); return; } void submit(); }}
          disabled={posting}
          aria-disabled={!readyToPost || posting}
          style={{ display: "block", width: "100%", padding: "12px 10px", borderRadius: 10, border: "none", background: posting ? "#6b7280" : readyToPost ? "#111827" : "#9ca3af", color: "#fff", fontSize: 15, fontWeight: 700, cursor: posting ? "wait" : readyToPost ? "pointer" : "not-allowed", marginTop: 14 }}
        >
          {posting ? t("posting") : t("adWatchedPost")}
        </button>
      )}

      {/* Missing-items checklist (Li, 2026-12-06; hidden by default
          Li feedback 2026-12-09, item 9): only shown after the user
          taps the primary button while required items are incomplete.
          Disappears once everything is complete. */}
      {showChecklist && missing.length > 0 && (
        <div style={{ marginTop: 10, border: "1px solid #fde68a", background: "#fffbeb", borderRadius: 8, padding: "10px 12px", fontSize: 13, lineHeight: 1.7 }}>
          <div style={{ fontWeight: 700, marginBottom: 2 }}>{t("missingTitle")}</div>
          <ul style={{ margin: 0, paddingLeft: 18, color: "#374151" }}>
            {missing.includes("stance") && <li>{t("missingStance")}</li>}
            {missing.includes("reason") && <li>{t("missingReason")}</li>}
            {missing.includes("rules") && <li>{t("missingRules")}</li>}
            {missing.includes("ad") && <li>{t("missingAd")}</li>}
          </ul>
        </div>
      )}

      {/* Anonymous-only hint under the buttons — hidden while ads are
          temporarily disabled (ADS_DISABLED), since nobody watches an
          ad then and the hint would mislead. */}
      {!isMember && !ADS_DISABLED && (
        <p style={{ fontSize: 13, color: "#6b7280", marginTop: 10 }}>
          {t("adMemberHint")}{" "}
          <Link href="/signup" style={{ color: "#2563eb", fontWeight: 600 }}>{t("signUpNow")} →</Link>
        </p>
      )}

      {showAd && (
        <AdPlayer
          ad={adKind}
          onFinished={() => void onAdFinished()}
          onClose={() => setShowAd(false)}
        />
      )}
    </section>
  );
}
