// Opinion Wall — homepage.
// Global ranking, nationality filter (continent-grouped panel), search,
// adaptive grid, 20 per page with Load more. US podium pinned on the
// default view: Trump, Vance, Warren, DeSantis, Newsom, Mamdani —
// country / continent / org filters are NOT pinned.

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LEADERS, boardLeaders, countriesOf, gradeOf, proShare, Leader } from "@/data/leaders";
import { useApp, leaderName, countryName, roleName } from "@/lib/store";
import { CONTINENTS, CONTINENT_ZH } from "@/lib/i18n";
import { LeaderAvatar } from "@/components/Avatar";
import HelpPopup from "@/components/HelpPopup";

const PAGE = 20;

function LeaderCard({ leader, rank }: { leader: Leader; rank: number }) {
  const { lang } = useApp();
  const total = leader.pros + leader.cons;
  return (
    <Link
      href={`/leader/${leader.slug}/`}
      style={{ textDecoration: "none", color: "inherit", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, display: "block" }}
    >
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <LeaderAvatar name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={leader.photoFile} size={64} grade={gradeOf(leader)} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>{leaderName(leader, lang)}</div>
          <div style={{ fontSize: 12, color: "#6b7280", lineHeight: 1.35 }}>
            {roleName(leader, lang)} · {countryName(leader, lang)}
          </div>
          <div style={{ fontSize: 12, color: "#374151", marginTop: 4 }}>
            PROS {proShare(leader)}% / CONS {100 - proShare(leader)}% · {total} votes
          </div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>
            Score {leader.pros * 10 - leader.cons * 10 >= 0 ? "+" : ""}{leader.pros * 10 - leader.cons * 10} · #{rank}
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { t, lang } = useApp();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<{ type: "all" | "continent" | "country" | "org"; value: string } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);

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
    // Pinning applies to the DEFAULT view only; any filter/search unpins.
    if (filter || query.trim()) {
      list = [...list].sort((a, b) => b.pros + b.cons - (a.pros + a.cons));
    }
    return list;
  }, [board, filter, query]);

  const visible = filtered.slice(0, shown);
  const filterLabel = !filter
    ? t("allCountries")
    : filter.type === "continent"
      ? (lang === "zh-CN" || lang === "zh-TW" ? CONTINENT_ZH[filter.value as keyof typeof CONTINENT_ZH] ?? filter.value : filter.value)
      : filter.value === "Global" ? t("global") : filter.value === "Regional" ? t("regional") : filter.value;

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "24px 16px" }}>
      <HelpPopup />
      <h1 style={{ fontSize: 44, margin: "8px 0 4px", color: "#10233f", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {t("rankingTitle")}
      </h1>
      <p style={{ color: "#6b7280", margin: "0 0 16px" }}>
        {LEADERS.length} leaders · {t("global")} · PROS vs CONS, voted by real people.
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
          placeholder={t("searchPlaceholder")}
          aria-label="Search"
          style={{ flex: 1, minWidth: 220, padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15 }}
        />
        <button
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15 }}
        >
          🌍 {filterLabel} ▾
        </button>
      </div>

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
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 6, marginTop: 4 }}>
                  {list.map((x) => (
                    <button
                      key={x.code + x.en}
                      onClick={() => { setFilter({ type: "country", value: x.code }); setShown(PAGE); setPanelOpen(false); }}
                      style={{ textAlign: "left", padding: "6px 8px", borderRadius: 6, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: 13 }}
                    >
                      {lang === "zh-CN" || lang === "zh-TW" ? x.zh : x.en} ({x.count})
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
        {visible.map((l, i) => (
          <LeaderCard key={l.slug} leader={l} rank={i + 1} />
        ))}
      </div>

      {visible.length === 0 && <p style={{ color: "#6b7280", padding: 24 }}>No leaders match. Try another name, or nominate the missing figure.</p>}

      {filtered.length > shown && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button
            onClick={() => setShown((s) => s + PAGE)}
            style={{ padding: "12px 24px", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600 }}
          >
            {t("loadMore")} ({shown} / {filtered.length})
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
