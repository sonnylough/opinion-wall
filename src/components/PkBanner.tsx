// Opinion Wall — homepage "This week's PK" entry point (Li, 2026-12-10).
// A single compact strip under the search bar linking to the live PK
// (or the next upcoming one when none is live). It renders nothing
// when there is no live/upcoming event. Leaders resolve from the
// merged roster; a side whose leader is not listed yet shows its
// slug instead of a name. No vote counts here — the PK page has them.

"use client";

import Link from "next/link";
import { livePkEvent, nextPkEvent, pkDateRange, pkStatus } from "@/data/pk-events";
import { useApp } from "@/lib/store";
import LeaderName from "@/components/LeaderName";

export default function PkBanner() {
  const { t, lang, allLeaders } = useApp();
  const ev = livePkEvent() ?? nextPkEvent();
  if (!ev) return null;
  const status = pkStatus(ev);
  const leaderA = allLeaders.find((l) => l.slug === ev.leaderA);
  const leaderB = allLeaders.find((l) => l.slug === ev.leaderB);
  const title = lang === "zh-CN" || lang === "zh-TW" ? ev.titleZh : ev.titleEn;
  const badgeBg = status === "live" ? "#16a34a" : "#d97706";
  const badgeLabel = status === "live" ? t("pkLive") : t("pkUpcoming");
  return (
    <Link
      href={`/pk/${ev.slug}/`}
      style={{
        display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
        background: "#111827", color: "#fff", borderRadius: 12,
        padding: "10px 14px", marginBottom: 12, textDecoration: "none",
      }}
    >
      <span style={{ padding: "2px 8px", borderRadius: 999, background: badgeBg, fontSize: 11, fontWeight: 800, flexShrink: 0 }}>
        {badgeLabel}
      </span>
      <span style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap" }}>{t("pkThisWeek")}</span>
      <span style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>
        {title}: {leaderA ? <LeaderName leader={leaderA} lang={lang} /> : ev.leaderA}
        {" "}
        <span style={{ fontWeight: 900 }}>{t("pkVs")}</span>
        {" "}
        {leaderB ? <LeaderName leader={leaderB} lang={lang} /> : ev.leaderB}
      </span>
      <span style={{ fontSize: 12, color: "rgba(255,255,255,.75)", whiteSpace: "nowrap", flexShrink: 0 }}>
        {pkDateRange(ev)}
      </span>
      <span style={{ fontSize: 14, fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0 }}>
        {status === "live" ? t("pkVoteNow") : t("pkViewEvent")} →
      </span>
    </Link>
  );
}
