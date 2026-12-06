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
import { useEffect, useMemo, useRef, useState } from "react";
import { LEADERS, boardLeaders, countriesOf, flagEmoji, gradeFromVotes, shareFromVotes, scoreFromVotes, Leader } from "@/data/leaders";
import { useApp, leaderName, countryName } from "@/lib/store";
import { CONTINENTS, CONTINENT_ZH } from "@/lib/i18n";
import { LeaderPhoto } from "@/components/Avatar";
import HelpPopup from "@/components/HelpPopup";

const PAGE = 20;

type SortMode = "heat" | "positive" | "default";

function LeaderCard({ leader, pos, neg }: { leader: Leader; pos: number; neg: number }) {
  const { t, lang } = useApp();
  const total = pos + neg;
  const share = shareFromVotes(pos, neg);
  const grade = gradeFromVotes(pos, neg);
  const score = scoreFromVotes(pos, neg);
  const signed = score > 0 ? `+${score}` : `${score}`;
  return (
    <Link
      href={`/leader/${leader.slug}/`}
      style={{ textDecoration: "none", color: "inherit", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", display: "block" }}
    >
      <LeaderPhoto name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={leader.photoFile} grade={grade} />
      <div style={{ padding: "8px 8px 10px" }}>
        <div
          className="ow-serif"
          style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
        >
          {leaderName(leader, lang)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#6b7280", marginTop: 2, minWidth: 0 }}>
          <span>{flagEmoji(leader.countryCode)}</span>
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{countryName(leader, lang)}</span>
          <span
            title={countryName(leader, lang)}
            style={{ flexShrink: 0, width: 16, height: 16, borderRadius: "50%", background: "#374151", color: "#fff", fontSize: 10, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            ?
          </span>
        </div>
        <div style={{ fontSize: 13, color: "#dc2626", fontWeight: 600, marginTop: 4 }}>
          🔥 {t("scoreWord")} {signed}
        </div>
        <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
          {total === 0 ? t("noVotesYet") : `PROS ${share}% / CONS ${100 - share}% · ${total} ${t("votes")}`}
        </div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { t, lang, boardCounts, loadBoardCounts } = useApp();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<{ type: "all" | "continent" | "country" | "org"; value: string } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [sort, setSort] = useState<SortMode>("heat");
  const [shown, setShown] = useState(PAGE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { void loadBoardCounts(); }, [loadBoardCounts]);

  const board = useMemo(() => boardLeaders(), []);
  const countries = useMemo(() => countriesOf(LEADERS), []);

  const filtered = useMemo(() => {
    let list = board;
    if (filter) {
      if (filter.type === "continent") list = list.filter((l) => l.continent === filter.value);
      else if (filter.type === "country") list = list.filter((l) => l.countryCode === filter.value);
      else if (filter.type === "org") list = list.filter((l) => l.org || l.continent === filter.value);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((l) =>
        l.nameEn.toLowerCase().includes(q) ||
        l.nameZh.includes(query.trim()) ||
        l.countryEn.toLowerCase().includes(q) ||
        l.countryZh.includes(query.trim()),
      );
    }
    return list;
  }, [board, filter, query]);

  const sorted = useMemo(() => {
    if (sort === "default") return filtered;
    const counts = boardCounts;
    const z = { pos: 0, neg: 0 };
    if (sort === "heat") {
      // Heat = live score ranking (score desc, then total votes desc).
      // All-zero at launch keeps board order (stable sort).
      return [...filtered].sort((a, b) => {
        const ca = counts[a.slug] ?? z;
        const cb = counts[b.slug] ?? z;
        const sa = ca.pos - ca.neg;
        const sb = cb.pos - cb.neg;
        if (sb !== sa) return sb - sa;
        return (cb.pos + cb.neg) - (ca.pos + ca.neg);
      });
    }
    // Positive share: live positive share desc; no votes = 0, sinks last.
    return [...filtered].sort((a, b) => {
      const ca = counts[a.slug] ?? z;
      const cb = counts[b.slug] ?? z;
      return shareFromVotes(cb.pos, cb.neg) - shareFromVotes(ca.pos, ca.neg);
    });
  }, [filtered, sort, boardCounts]);

  const visible = sorted.slice(0, shown);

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
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "16px 16px 24px" }}>
      <HelpPopup />
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>{t("home")}</div>

      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
        placeholder={t("searchPlaceholder")}
        aria-label="Search"
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px 16px", borderRadius: 999, border: "1px solid #d1d5db", fontSize: 15, background: "#fff" }}
      />

      <h1 className="ow-title">{t("rankingTitle")}</h1>
      <p style={{ textAlign: "center", color: "#6b7280", margin: "0 0 16px", fontSize: 14 }}>
        {t("rankingSubtitle")}
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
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
      </div>

      <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 16px", lineHeight: 1.6 }}>
        {t("scoreExplainer")}
      </p>

      {panelOpen && (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <button onClick={() => { setFilter(null); setShown(PAGE); setPanelOpen(false); }} style={chipStyle(!filter)}>{t("allCountries")}</button>
            <button onClick={() => { setFilter({ type: "org", value: "Global" }); setShown(PAGE); setPanelOpen(false); }} style={chipStyle(filter?.value === "Global")}>🌐 {t("global")}</button>
            <button onClick={() => { setFilter({ type: "org", value: "Regional" }); setShown(PAGE); setPanelOpen(false); }} style={chipStyle(filter?.value === "Regional")}>🏛️ {t("regional")}</button>
          </div>
          {CONTINENTS.map((c) => {
            const list = countries.filter((x) => x.continent === c);
            if (!list.length) return null;
            return (
              <div key={c} style={{ marginBottom: 12 }}>
                <button
                  onClick={() => { setFilter({ type: "continent", value: c }); setShown(PAGE); setPanelOpen(false); }}
                  style={{ background: "none", border: "none", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "4px 0", color: "#10233f" }}
                >
                  {lang === "zh-CN" || lang === "zh-TW" ? CONTINENT_ZH[c] : c} ▸
                </button>
                <div className="ow-country-grid">
                  {list.map((x) => (
                    <button
                      key={x.code + x.en}
                      onClick={() => { setFilter({ type: "country", value: x.code }); setShown(PAGE); setPanelOpen(false); }}
                      style={{ textAlign: "left", padding: "6px 8px", borderRadius: 6, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: 13, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                    >
                      {flagEmoji(x.code)} {lang === "zh-CN" || lang === "zh-TW" ? x.zh : x.en} ({x.count})
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="ow-board">
        {visible.map((l) => {
          const c = boardCounts[l.slug] ?? { pos: 0, neg: 0 };
          return <LeaderCard key={l.slug} leader={l} pos={c.pos} neg={c.neg} />;
        })}
      </div>

      {visible.length === 0 && <p style={{ color: "#6b7280", padding: 24 }}>No leaders match. Try another name, or nominate the missing figure.</p>}

      <div ref={sentinelRef} aria-hidden style={{ height: 1 }} />

      {sorted.length > shown && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button
            onClick={() => setShown((s) => s + PAGE)}
            style={{ padding: "12px 24px", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600 }}
          >
            {t("loadMore")} ({shown} / {sorted.length})
          </button>
        </div>
      )}
    </div>
  );
}

function chipStyle(active: boolean): React.CSSProperties {
  return {
    padding: "8px 14px", borderRadius: 999, cursor: "pointer", fontSize: 14,
    border: active ? "2px solid #10233f" : "1px solid #d1d5db",
    background: active ? "#e4f1fa" : "#fff", fontWeight: active ? 700 : 400,
  };
}
