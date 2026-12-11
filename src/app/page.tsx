// Opinion Wall — homepage (Muse v74 look, live counts only).
// Centered serif title, full-width search, All-countries filter +
// Heat / Positive share / Default order sorting, score explainer, and
// vertical portrait cards (photo on top). Cards show LIVE vote units
// from Supabase (reasons + endorsements) via loadBoardCounts — the
// static seed pros/cons in leaders.ts are NEVER displayed. With an
// empty live DB every card shows Score 0 / "No votes yet".
// Default ranking pins Trump, Vance, Warren, DeSantis, Newsom, Mamdani;
// any filter/search keeps board order (no pinning) and sorting applies
// on top. 20 per page, scroll sentinel + Load more button.

"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { boardLeaders, countriesOf, gradeFromVotes, shareFromVotes, scoreFromVotes, subdivisionOf, subdivName, addedDate, Leader } from "@/data/leaders";
import { useApp, countryName } from "@/lib/store";
import { toTraditional } from "@/lib/zh-tw";
import { CONTINENTS, CONTINENT_ZH } from "@/lib/i18n";
import { LeaderPhoto, FlagImg } from "@/components/Avatar";
import LeaderName from "@/components/LeaderName";
import StanceIcon from "@/components/StanceIcon";
import PkBanner from "@/components/PkBanner";
import { taiwanBlackoutNow, isTaiwanLeader } from "@/lib/blackout";

const PAGE = 20;

type SortMode = "heat" | "positive" | "default";

function LeaderCard({ leader, pos, neg, sort, blackout, countsLoaded, countsFailed }: { leader: Leader; pos: number; neg: number; sort: SortMode; blackout: boolean; countsLoaded: boolean; countsFailed: boolean }) {
  const { t, lang, leaderPhotos } = useApp();
  // Taiwan election blackout (Li, 2026-12-09): during the blackout the
  // aggregated ratings for Republic of China (Taiwan) leaders are hidden
  // — no positive share, score, grade or vote counts anywhere on the card.
  const ratingHidden = blackout && isTaiwanLeader(leader.countryCode);
  // Approved DB portrait from the DB wins over the static seed photo —
  // any license, not only AI-generated (Li, 2026-12-07: an approved
  // PD/CC upload must show after approval, same rule as the detail page).
  const db = leaderPhotos[leader.slug];
  const photoFile = db && db.photoUrl ? db.photoUrl : leader.photoFile;
  const total = pos + neg;
  const share = shareFromVotes(pos, neg);
  const grade = gradeFromVotes(pos, neg);
  const score = scoreFromVotes(pos, neg);
  const signed = score > 0 ? `+${score}` : `${score}`;
  // Card metric follows the sort mode (Li, 2026-12-06): Heat highlights
  // total interactions, Positive share highlights the positive rate,
  // Default shows the net Score. During a Taiwan election blackout the
  // metric is replaced by the blackout note (no numbers at all).
  const metric = ratingHidden ? (
    <div style={{ fontSize: 12, color: "#6b7280", fontWeight: 600, marginTop: 4 }}>
      {t("blackoutNote")}
    </div>
  ) : !countsLoaded ? (
    // D02 (2026-12-10): votes not loaded yet are unknown, not zero —
    // show "loading" (or "unavailable" on fetch failure) instead of a
    // false 0 / "No votes yet". The card identity (photo, name, link)
    // still renders, so the static HTML keeps real content for SEO.
    <div style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600, marginTop: 4 }}>
      {countsFailed ? t("votesUnavailable") : t("loading")}
    </div>
  ) : sort === "heat" ? (
      <div style={{ fontSize: 13, color: "#dc2626", fontWeight: 600, marginTop: 4 }}>
        {t("heatValue").replace("{n}", String(total))}
      </div>
    ) : sort === "positive" ? (
      <div style={{ fontSize: 13, color: "#16a34a", fontWeight: 600, marginTop: 4 }}>
        {total === 0 ? t("noVotesYet") : (<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><StanceIcon stance="positive" size={20} /> {share}% {t("positiveWord")}</span>)}
      </div>
    ) : (
      <div style={{ fontSize: 13, color: "#dc2626", fontWeight: 600, marginTop: 4 }}>
        🔥 {t("scoreWord")} {signed}
      </div>
    );
  return (
    <Link
      href={`/leader/${leader.slug}/`}
      style={{ textDecoration: "none", color: "inherit", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", display: "block" }}
    >
      <LeaderPhoto slug={leader.slug} name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={photoFile} underlightUrl={db?.underlightUrl ?? null} grade={grade} posShare={share} totalVotes={total} hideRating={ratingHidden} contributeTip={t("contributePortraitTip")} />
      <div style={{ padding: "8px 8px 10px" }}>
        <div
          className="ow-serif"
          style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
        >
          <LeaderName leader={leader} lang={lang} />
        </div>
        {/* Country row (Li, 2026-12-06): NO "?" badge — a long name is
            simply truncated with an ellipsis, and hovering the name itself
            shows the full name (title attribute). No extra icon needed. */}
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#6b7280", marginTop: 2, minWidth: 0 }}>
          <FlagImg code={leader.countryCode} width={20} height={15} alt={countryName(leader, lang)} />
          <span title={countryName(leader, lang)} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{countryName(leader, lang)}</span>
        </div>
        {metric}
        {!ratingHidden && (
          <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
            {!countsLoaded
              ? (countsFailed ? t("votesUnavailable") : t("loading"))
              : total === 0 ? t("noVotesYet") : `PROS ${share}% / CONS ${100 - share}% · ${total} ${t("votes")}`}
          </div>
        )}
      </div>
    </Link>
  );
}

// Nominate card — restored from the Muse version (Li, 2026-12-07: this
// feature existed before and was lost in the rebuild). A dashed card at
// the TRUE end of a single-country ranking: only when there is no
// continent/org/state filter and no more pages to load. Clicking opens
// Submit Figure with the country LOCKED — the figure must belong to
// this country or the nomination is rejected (see submit/page.tsx).
// Restored from the original Muse version (Li, 2026-12-07): a dashed
// card at the TRUE end of a single-country OR single-state ranking.
// A state tile (e.g. California) links to /submit/?state=us-ca and the
// nomination is locked to that state.
function NominateTile({ countryCode, stateCode }: { countryCode?: string; stateCode?: string }) {
  const { t, lang, allLeaders } = useApp();
  const leader = countryCode ? allLeaders.find((l) => l.countryCode === countryCode) : undefined;
  const name = countryCode ? (leader ? countryName(leader, lang) : countryCode) : subdivName(stateCode!);
  const href = countryCode
    ? `/submit/?country=${encodeURIComponent(countryCode)}`
    : `/submit/?state=${encodeURIComponent(stateCode!)}`;
  return (
    <Link
      href={href}
      style={{ textDecoration: "none", color: "inherit", background: "#fff", border: "2px dashed #d1d5db", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: 12, textAlign: "center", minHeight: 176 }}
    >
      <span className="ow-serif" style={{ fontWeight: 800, fontSize: 14, lineHeight: 1.4 }}>
        {t("nominateInCountry").replace("{name}", name)}
      </span>
      <span style={{ fontSize: 11, lineHeight: 1.5, color: "#6b7280" }}>
        {t("nominateCardHint").replace("{name}", name)}
      </span>
    </Link>
  );
}

// Short codes shown in the emblem circles of the Global / Regional
// sections of the country panel (Muse version). No logo images —
// initials only (e.g. no FIFA trademark image).
const ORG_SHORT: Record<string, string> = {
  "United Nations": "UN",
  "World Health Organization": "WHO",
  "International Atomic Energy Agency": "IAEA",
  "World Bank": "WB",
  "International Monetary Fund": "IMF",
  "World Trade Organization": "WTO",
  "Asia-Pacific Economic Cooperation": "APEC",
  OPEC: "OPEC",
  FIFA: "FIFA",
  "International Olympic Committee": "IOC",
  "European Union": "EU",
  NATO: "NATO",
  "Asian Football Confederation": "AFC",
  UEFA: "UEFA",
  "Olympic Council of Asia": "OCA",
  "European Olympic Committees": "EOC",
  "Panam Sports": "PS",
  "Association of National Olympic Committees of Africa": "ANOCA",
  "World Aquatics": "WAQ",
  "World Athletics": "WAT",
};

function OrgEmblem({ code }: { code: string }) {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: 26, height: 26, minWidth: 26, borderRadius: "50%",
        background: "#eef2f7", border: "1px solid #cbd5e1",
        fontSize: code.length > 3 ? 8 : 10, fontWeight: 700, color: "#10233f",
        letterSpacing: 0, flexShrink: 0,
      }}
    >
      {code}
    </span>
  );
}

export default function HomePage() {
  const { t, lang, boardCounts, loadBoardCounts, leaderPhotos, loadLeaderPhotos, allLeaders, boardCountsLoaded, boardCountsFailed, boardCountsUpdatedAt, dbLeadersLoaded } = useApp();
  // Taiwan election blackout (Li, 2026-12-09): computed once per render
  // from the Taipei date (plus the ?tw-blackout=1 test override) and
  // passed to every card + the sort, so no Taiwan ranking number leaks.
  const blackout = taiwanBlackoutNow();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<{ type: "all" | "continent" | "country" | "org" | "state"; value: string } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [sort, setSort] = useState<SortMode>("heat");
  // Default sort has two sub-options (Li, 2026-12-06): "az" (photo first,
  // then name A–Z) and "newest" (newly added first, new-to-old).
  const [defaultMode, setDefaultMode] = useState<"az" | "newest">("az");
  const [shown, setShown] = useState(PAGE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { void loadBoardCounts(); }, [loadBoardCounts]);

  // Breadcrumb country/org links land here as ?country=<code> /
  // ?org=<name> / ?continent=<name> / ?state=<code> — apply that filter
  // on first load (validated against the roster, so a bad param is ignored).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const country = params.get("country");
    const org = params.get("org");
    const continent = params.get("continent");
    const state = params.get("state");
    if (country && allLeaders.some((l) => l.countryCode === country)) {
      setFilter({ type: "country", value: country });
    } else if (org && allLeaders.some((l) => l.countryEn === org)) {
      setFilter({ type: "org", value: org });
    } else if (continent && allLeaders.some((l) => l.continent === continent)) {
      setFilter({ type: "continent", value: continent });
    } else if (state && allLeaders.some((l) => subdivisionOf(l)?.code === state)) {
      setFilter({ type: "state", value: state });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allLeaders]);

  // Logo = home (Li, 2026-12-06): the header logo dispatches "ow:go-home"
  // on click. Same-route navigation does not remount this page, so without
  // this the filter/search would survive the click. Reset everything to
  // the clean homepage (no filter, no search, first page, panel closed).
  useEffect(() => {
    const goHome = () => {
      setFilter(null);
      setQuery("");
      setShown(PAGE);
      setPanelOpen(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("ow:go-home", goHome);
    return () => window.removeEventListener("ow:go-home", goHome);
  }, []);

  // Homepage title sizing (Muse v74): titleUnits counts capitals 0.66,
  // other letters 0.49, spaces 0.27. The title must auto-fit the phone
  // width (Li, 2026-12-08 — it overflowed the frame on mobile).
  // Two causes fixed here:
  //  1. The old formula sized from the VIEWPORT (96/units vw) but the
  //     title sits in a container with 16px side padding, so on a phone
  //     the base size was already wider than the container.
  //  2. The shrink guard ran only once on mount / fonts.ready. Noto
  //     Serif SC is a Google webfont that can finish AFTER fonts.ready
  //     resolves, widening the text with no re-check.
  // Now the size is computed from the actual container width
  // (el.clientWidth) and the shrink measurement runs on mount, on
  // fonts.ready, on every font load finishing, and on resize — so the
  // title always fits its frame.
  const titleText = t("rankingTitle");
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const titleUnits = useMemo(() => {
    let units = 0;
    for (const ch of titleText) {
      if (ch === " ") units += 0.27;
      else if (ch >= "A" && ch <= "Z") units += 0.66;
      else units += 0.49;
    }
    return units || 1;
  }, [titleText]);
  const [titlePx, setTitlePx] = useState(44);
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    const fit = () => {
      // Fit to the container (not the viewport): 96% of the available
      // width divided by the estimated text width in em.
      const base = Math.min(44, Math.max(9, (el.clientWidth * 0.96) / titleUnits));
      el.style.fontSize = `${base}px`;
      // Measure the real rendered width (webfont metrics) and shrink
      // if it still overflows. scrollWidth > clientWidth means overflow.
      const ratio = el.scrollWidth / el.clientWidth;
      const px = ratio > 1 ? Math.max(9, base / ratio) : base;
      el.style.fontSize = `${px}px`;
      setTitlePx(px);
    };
    fit();
    const onResize = () => fit();
    window.addEventListener("resize", onResize);
    let cancelled = false;
    document.fonts?.ready?.then(() => { if (!cancelled) fit(); });
    const onFontsDone = () => { if (!cancelled) fit(); };
    document.fonts?.addEventListener?.("loadingdone", onFontsDone);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      document.fonts?.removeEventListener?.("loadingdone", onFontsDone);
    };
  }, [titleText, titleUnits]);

  // Merged roster (Li, 2026-12-07): static seed + DB-added leaders.
  // boardLeaders keeps the pinned top 6 + Muse board order on the
  // merged list; DB-only rows append after the static roster and
  // interleave in like the rest.
  const board = useMemo(() => boardLeaders(allLeaders), [allLeaders]);
  const countries = useMemo(() => countriesOf(allLeaders), [allLeaders]);

  const filtered = useMemo(() => {
    let list = board;
    if (filter) {
      if (filter.type === "continent") list = list.filter((l) => l.continent === filter.value);
      else if (filter.type === "country") list = list.filter((l) => l.countryCode === filter.value);
      else if (filter.type === "org") list = list.filter((l) => l.countryEn === filter.value);
      else if (filter.type === "state") list = list.filter((l) => subdivisionOf(l)?.code === filter.value);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((l) =>
        l.nameEn.toLowerCase().includes(q) ||
        l.nameZh.includes(query.trim()) ||
        toTraditional(l.nameZh).includes(query.trim()) ||
        l.countryEn.toLowerCase().includes(q) ||
        l.countryZh.includes(query.trim()) ||
        toTraditional(l.countryZh).includes(query.trim()),
      );
    }
    return list;
  }, [board, filter, query]);

  // A leader counts as "has photo" when it has a static photo OR an
  // approved AI portrait in the DB (Li, 2026-12-07).
  const hasPhoto = (l: Leader) => {
    const db = leaderPhotos[l.slug];
    return !!((db && db.photoUrl) || l.photoFile);
  };

  // Sort modes (Li, 2026-12-06 — three distinct browsing intents):
  // - Heat: who is being talked about MOST (total interactions = all
  //   votes, positive + negative). A much-discussed figure ranks first
  //   even with a negative score. All-zero at launch keeps board order
  //   (stable sort), so Trump / Xi / von der Leyen stay on top.
  //   (Time-decay 24h weighting needs vote timestamps — not in
  //   boardCounts yet; total interactions is the launch behaviour.)
  // - Positive share: best reputation. A 5-vote minimum threshold keeps
  //   a 1-vote 100% figure from outranking a 950/50 95% figure: leaders
  //   with >= 5 votes rank first (by share desc), under-5s after.
  // - Default: objective directory, two sub-options (Li, 2026-12-06):
  //   "az" = photo first, then name A–Z; "newest" = newly added first
  //   (new-to-old by addedDate). Both never move with votes.
  const sorted = useMemo(() => {
    if (sort === "default") {
      if (defaultMode === "newest") {
        // Newest first (new-to-old); ties (same add date) by name A–Z.
        return [...filtered].sort((a, b) => {
          const d = addedDate(b).localeCompare(addedDate(a));
          if (d !== 0) return d;
          return a.nameEn.localeCompare(b.nameEn, "en");
        });
      }
      return [...filtered].sort((a, b) => {
        const pa = hasPhoto(a) ? 0 : 1;
        const pb = hasPhoto(b) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return a.nameEn.localeCompare(b.nameEn, "en");
      });
    }
    const counts = boardCounts;
    const z = { pos: 0, neg: 0 };
    // Taiwan election blackout (Li, 2026-12-09): a Taiwan leader's votes
    // must not order the list either — in vote-based sorts their counts
    // read as zero, so they keep their static board order instead of a
    // ranking. Default (A–Z / Newest) never uses votes.
    const countsFor = (l: Leader) =>
      blackout && isTaiwanLeader(l.countryCode) ? z : (counts[l.slug] ?? z);
    if (sort === "heat") {
      // Heat = total interactions desc (pos + neg), then board order.
      return [...filtered].sort((a, b) => {
        const ca = countsFor(a);
        const cb = countsFor(b);
        return (cb.pos + cb.neg) - (ca.pos + ca.neg);
      });
    }
    // Positive share: >= 5 votes first (share desc), under-5s after
    // (share desc). No votes = 0 share, sinks last.
    const MIN_VOTES = 5;
    return [...filtered].sort((a, b) => {
      const ca = countsFor(a);
      const cb = countsFor(b);
      const ta = ca.pos + ca.neg;
      const tb = cb.pos + cb.neg;
      const ga = ta >= MIN_VOTES ? 0 : 1;
      const gb = tb >= MIN_VOTES ? 0 : 1;
      if (ga !== gb) return ga - gb;
      return shareFromVotes(cb.pos, cb.neg) - shareFromVotes(ca.pos, ca.neg);
    });
  }, [filtered, sort, boardCounts, defaultMode, leaderPhotos, blackout]);

  const visible = sorted.slice(0, shown);

  // Approved AI portraits for the visible cards (Li, 2026-12-07: the
  // homepage never read DB photos, so an approved portrait only showed
  // on the detail page). Runs when the visible set changes; already
  // fetched slugs are skipped inside loadLeaderPhotos.
  useEffect(() => {
    void loadLeaderPhotos(sorted.slice(0, shown).map((l) => l.slug));
  }, [sorted, shown, loadLeaderPhotos]);

  // Scroll sentinel: load the next page when the user reaches the bottom.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setShown((s) => (s < sorted.length ? s + PAGE : s));
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [sorted.length]);

  const filterLabel = !filter
    ? t("allCountries")
    : filter.type === "continent"
      ? (lang === "zh-CN" || lang === "zh-TW" ? CONTINENT_ZH[filter.value as keyof typeof CONTINENT_ZH] ?? filter.value : filter.value)
      : filter.type === "state"
        ? subdivName(filter.value)
        : filter.value === "Global" ? t("global") : filter.value === "Regional" ? t("regional") : filter.value;

  const sortBtn = (mode: SortMode, label: string) => (
    <button
      key={mode}
      onClick={() => setSort(mode)}
      aria-pressed={sort === mode}
      style={{
        padding: "8px 16px", borderRadius: 999, cursor: "pointer", fontSize: 14, fontWeight: sort === mode ? 700 : 400,
        border: "none", background: sort === mode ? "#111827" : "#fff", color: sort === mode ? "#fff" : "#111827",
        boxShadow: sort === mode ? "none" : "inset 0 0 0 1px #d1d5db",
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "16px 16px 24px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>{t("home")}</div>

      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
        placeholder={t("searchPlaceholder")}
        aria-label="Search"
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px 16px", borderRadius: 999, border: "1px solid #d1d5db", fontSize: 15, background: "#fff" }}
      />

      {/* Weekly PK (Li, 2026-12-10): one compact strip linking to the
          live PK; renders nothing when no event is live/upcoming. */}
      <PkBanner />

      <h1 ref={titleRef} className="ow-title" style={{ fontSize: titlePx }}>{titleText}</h1>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 8, marginTop: 16 }}>
        <button
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          style={{ padding: "10px 16px", borderRadius: 999, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15 }}
        >
          🌐 {filterLabel} ▾
        </button>
        <span style={{ fontSize: 14, color: "#374151" }}>{t("sortBy")}</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {sortBtn("heat", t("sortHeat"))}
          {sortBtn("positive", t("sortPositiveShare"))}
          {sortBtn("default", t("sortDefault"))}
        </div>
        {/* Default has two sub-options (Li, 2026-12-06): A–Z (photo first,
            then name A–Z) and Newest (newly added first, new-to-old). */}
        {sort === "default" && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["az", "newest"] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setDefaultMode(m); setShown(PAGE); }}
                aria-pressed={defaultMode === m}
                style={{
                  padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontSize: 13, fontWeight: defaultMode === m ? 700 : 400,
                  border: "none", background: defaultMode === m ? "#111827" : "#f3f4f6", color: defaultMode === m ? "#fff" : "#111827",
                }}
              >
                {m === "az" ? t("sortAz") : t("sortNewest")}
              </button>
            ))}
          </div>
        )}
      </div>

      <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 16px", lineHeight: 1.6 }}>
        {t("scoreExplainer")}
        {/* D02: the snapshot's fetch time — the cache-refresh basis. */}
        {boardCountsLoaded && boardCountsUpdatedAt && (
          <> · {t("dataUpdatedAt").replace("{time}", new Date(boardCountsUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}</>
        )}
      </p>

      {panelOpen && (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 16 }}>
          {/* "All countries" — black pill with a checkmark when active. */}
          <button
            onClick={() => { setFilter(null); setShown(PAGE); setPanelOpen(false); }}
            aria-pressed={!filter}
            style={{
              padding: "8px 16px", borderRadius: 999, cursor: "pointer", fontSize: 14, fontWeight: !filter ? 700 : 400,
              border: "none", background: !filter ? "#111827" : "#f3f4f6", color: !filter ? "#fff" : "#111827", marginBottom: 12,
            }}
          >
            {t("allCountries")}{!filter ? " ✓" : ""}
          </button>
          {(["Global", "Regional", ...CONTINENTS] as const).map((section) => {
            const list = countries.filter((x) => x.continent === section);
            if (!list.length) return null;
            const isOrgSection = section === "Global" || section === "Regional";
            const title = isOrgSection
              ? (section === "Global" ? t("global") : t("regional"))
              : (lang === "zh-CN" || lang === "zh-TW" ? CONTINENT_ZH[section as keyof typeof CONTINENT_ZH] ?? section : section);
            return (
              <div key={section} style={{ marginBottom: 12 }}>
                <button
                  onClick={() => { setFilter({ type: "continent", value: section }); setShown(PAGE); setPanelOpen(false); }}
                  style={{ background: "none", border: "none", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "4px 0", color: "#10233f" }}
                >
                  {title}
                </button>
                <div className="ow-country-grid">
                  {list.map((x) => {
                    const active = filter?.type === "org" && filter.value === x.en;
                    return (
                      <button
                        key={x.code + x.en}
                        onClick={() => {
                          setFilter(isOrgSection ? { type: "org", value: x.en } : { type: "country", value: x.code });
                          setShown(PAGE); setPanelOpen(false);
                        }}
                        aria-pressed={active}
                        style={{
                          display: "flex", alignItems: "center", gap: 6, textAlign: "left", padding: "6px 8px",
                          borderRadius: 6, border: active ? "2px solid #10233f" : "1px solid #e5e7eb",
                          background: active ? "#e4f1fa" : "#f9fafb", cursor: "pointer", fontSize: 13, minWidth: 0,
                          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                        }}
                      >
                        {isOrgSection ? (
                          <OrgEmblem code={ORG_SHORT[x.en] || x.en.slice(0, 2).toUpperCase()} />
                        ) : (
                          <FlagImg code={x.code} width={20} height={15} alt={x.en} />
                        )}
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {lang === "zh-CN" || lang === "zh-TW" ? x.zh : x.en}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="ow-board">
        {visible.map((l) => {
          const c = boardCounts[l.slug] ?? { pos: 0, neg: 0 };
          return <LeaderCard key={l.slug} leader={l} pos={c.pos} neg={c.neg} sort={sort} blackout={blackout} countsLoaded={boardCountsLoaded} countsFailed={boardCountsFailed} />;
        })}
        {filter?.type === "country" && sorted.length <= shown && (
          <NominateTile countryCode={filter.value} />
        )}
        {filter?.type === "state" && sorted.length <= shown && (
          <NominateTile stateCode={filter.value} />
        )}
      </div>

      {visible.length === 0 && <p style={{ color: "#6b7280", padding: 24 }}>No leaders match. Try another name, or nominate the missing figure.</p>}

      <div ref={sentinelRef} aria-hidden style={{ height: 1 }} />

      {sorted.length > shown && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button
            onClick={() => setShown((s) => s + PAGE)}
            style={{ padding: "12px 24px", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600 }}
          >
            {t("loadMore")}{dbLeadersLoaded ? ` (${shown} / ${sorted.length})` : ""}
          </button>
        </div>
      )}
    </div>
  );
}
