// Opinion Wall — PK Events list (client).
// One PK per week, newest first. Each card shows the two leaders, the
// date range, the live vote split, and a link to the PK page.
// Leaders resolve from the merged roster (useApp().allLeaders), so a
// leader added from the site appears without a rebuild. Vote counts
// come from Supabase (pk_votes, migration 0024); until the migration
// is run the counts read as "voting is being set up" and the cards
// still render.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pkDateRange, pkEventsNewestFirst, pkStatus, type PkEvent } from "@/data/pk-events";
import type { Dict } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { loadPkState, pkPhotoUrl, pkShares, type PkCounts } from "@/lib/pk";

function StatusBadge({ status, t }: { status: string; t: (k: keyof Dict) => string }) {
  const bg = status === "live" ? "#16a34a" : status === "upcoming" ? "#d97706" : "#6b7280";
  const label = status === "live" ? t("pkLive") : status === "upcoming" ? t("pkUpcoming") : t("pkEnded");
  return (
    <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, background: bg, color: "#fff", fontSize: 12, fontWeight: 700 }}>
      {label}
    </span>
  );
}

function EventCard({ event }: { event: PkEvent }) {
  const { t, lang, user, allLeaders, leaderPhotos, loadLeaderPhotos } = useApp();
  const status = pkStatus(event);
  const leaderA = allLeaders.find((l) => l.slug === event.leaderA);
  const leaderB = allLeaders.find((l) => l.slug === event.leaderB);
  const [counts, setCounts] = useState<PkCounts>({ a: 0, b: 0, total: 0 });
  const [tablesReady, setTablesReady] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => { void loadLeaderPhotos([event.leaderA, event.leaderB]); }, [loadLeaderPhotos, event.leaderA, event.leaderB]);
  useEffect(() => {
    let cancelled = false;
    void loadPkState(event.slug, event.leaderA, event.leaderB, user?.id ?? null).then((s) => {
      if (cancelled) return;
      setCounts(s.counts);
      setTablesReady(s.tablesReady);
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, [event.slug, event.leaderA, event.leaderB, user?.id]);

  const shares = pkShares(counts);
  const title = lang === "zh-CN" || lang === "zh-TW" ? event.titleZh : event.titleEn;
  const photoA = pkPhotoUrl(leaderA, leaderPhotos[event.leaderA]?.photoUrl);
  const photoB = pkPhotoUrl(leaderB, leaderPhotos[event.leaderB]?.photoUrl);

  const thumb = (photo: string | null, leader: { nameEn: string; roleEn: string } | undefined, slug: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={leader?.nameEn ?? slug} style={{ width: 56, height: 72, objectFit: "cover", borderRadius: 8, background: "#e5e7eb", flexShrink: 0 }} />
      ) : (
        <div style={{ width: 56, height: 72, borderRadius: 8, background: "#e5e7eb", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800, color: "#6b7280", flexShrink: 0 }}>
          {leader ? leader.nameEn.charAt(0) : "?"}
        </div>
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {leader ? leader.nameEn : t("pkLeaderNotListed")}
        </div>
        <div style={{ fontSize: 12, color: "#6b7280", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {leader ? leader.roleEn : slug}
        </div>
      </div>
    </div>
  );

  return (
    <Link href={`/pk/${event.slug}/`} style={{ textDecoration: "none", color: "inherit", display: "block", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 16, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
        <span className="ow-serif" style={{ fontWeight: 800, fontSize: 19, color: "#10233f" }}>{title}</span>
        <StatusBadge status={status} t={t} />
      </div>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>{pkDateRange(event)}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 12, alignItems: "center" }}>
        {thumb(photoA, leaderA, event.leaderA)}
        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: "50%", background: "#111827", color: "#fff", fontWeight: 900, fontSize: 13 }}>
          {t("pkVs")}
        </span>
        {thumb(photoB, leaderB, event.leaderB)}
      </div>
      <div style={{ marginTop: 14 }}>
        {!loaded ? (
          <div style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>{t("loading")}</div>
        ) : !tablesReady ? (
          <div style={{ fontSize: 13, color: "#6b7280", fontWeight: 600 }}>{t("pkVotingSoon")}</div>
        ) : (
          <>
            <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", background: "#e5e7eb" }}>
              <div style={{ width: `${shares.a}%`, background: "#2563eb" }} />
              <div style={{ width: `${shares.b}%`, background: "#dc2626" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#374151", marginTop: 6 }}>
              <span style={{ fontWeight: 700, color: "#2563eb" }}>{shares.a}%</span>
              <span style={{ fontWeight: 700 }}>{t("pkTotalVotes").replace("{n}", String(counts.total))}</span>
              <span style={{ fontWeight: 700, color: "#dc2626" }}>{shares.b}%</span>
            </div>
          </>
        )}
      </div>
      <div style={{ marginTop: 12, fontSize: 14, fontWeight: 700, color: "#2563eb" }}>
        {status === "live" ? t("pkVoteNow") : t("pkViewEvent")} →
      </div>
    </Link>
  );
}

export default function EventsPage() {
  const { t } = useApp();
  const events = pkEventsNewestFirst();
  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "16px 16px 24px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>
        <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
        {" > "}
        {t("events")}
      </div>
      <h1 className="ow-serif" style={{ fontSize: 28, fontWeight: 800, color: "#10233f", margin: "0 0 4px" }}>{t("eventsTitle")}</h1>
      <p style={{ fontSize: 14, color: "#6b7280", margin: "0 0 16px" }}>{t("eventsSubtitle")}</p>
      {events.length === 0 ? (
        <p style={{ color: "#6b7280" }}>{t("pkVotingSoon")}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {events.map((e) => <EventCard key={e.slug} event={e} />)}
        </div>
      )}
    </div>
  );
}
