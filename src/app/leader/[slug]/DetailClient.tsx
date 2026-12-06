// Opinion Wall — leader detail (client part).
// Photo + PROS/CONS bar (percentages + counts, S/A/B/C grade by positive
// share) + radar under the photo + tags under the radar + two-column
// walls: supporters LEFT, opponents RIGHT, middle vertical line.
// Each reason card has like/dislike (+1), a follow-up thread
// (Support / Rebuttal), a report button and an on-demand Translate
// button. Follow-ups do not count toward PROS% / CONS%.
// With no posts the walls show an empty state — the wall starts empty,
// never with invented posts. Composer below the walls.

"use client";

import { useEffect, useMemo, useState } from "react";
import { Leader } from "@/data/leaders";
import { useApp, leaderName, countryName, roleName } from "@/lib/store";
import { LeaderAvatar, UserAvatar, GhostAvatar } from "@/components/Avatar";
import PostComposer from "@/components/PostComposer";
import RadarChart from "@/components/RadarChart";
import Tags from "@/components/Tags";
import RebuttalThread from "@/components/RebuttalThread";
import { SHOW_PAID_SURFACES } from "@/lib/payments";

export default function DetailClient({ leader, share, grade }: { leader: Leader; share: number; grade: string }) {
  const { t, lang, posts, vote, loadLeaderData, user, suggestPortraitTo, translatePostText, translations, reportPost, backendConfigured } = useApp();
  const [translated, setTranslated] = useState<Record<string, boolean>>({});
  const [translateMsg, setTranslateMsg] = useState("");
  const [reportMsg, setReportMsg] = useState("");
  const [voteMsg, setVoteMsg] = useState("");
  const [photoFile, setPhotoFile] = useState("");
  const [license, setLicense] = useState("Public domain");
  const [portraitMsg, setPortraitMsg] = useState("");

  useEffect(() => { void loadLeaderData(leader.slug); }, [leader.slug, loadLeaderData]);

  const mine = useMemo(() => posts.filter((p) => p.leaderSlug === leader.slug), [posts, leader.slug]);
  const pros = mine.filter((p) => p.stance === "positive");
  const cons = mine.filter((p) => p.stance === "negative");
  const total = leader.pros + leader.cons;

  const doVote = async (postId: string, dir: 1 | -1) => {
    setVoteMsg("");
    const err = await vote(postId, dir);
    if (err) setVoteMsg(err);
  };

  const doTranslate = async (postId: string) => {
    setTranslateMsg("");
    if (translated[postId]) { setTranslated((m) => ({ ...m, [postId]: false })); return; }
    const res = await translatePostText(postId);
    if (res.error) { setTranslateMsg(res.error); return; }
    setTranslated((m) => ({ ...m, [postId]: true }));
  };

  const doReport = async (postId: string) => {
    setReportMsg("");
    const err = await reportPost(postId, "Reported from leader page");
    setReportMsg(err ? err : "Reported — the owner will review it. Thank you.");
  };

  const submitPortrait = async () => {
    setPortraitMsg("");
    if (!photoFile.trim()) { setPortraitMsg("Enter a Wikimedia Commons file name, e.g. \"Portrait.jpg\"."); return; }
    const err = await suggestPortraitTo(leader.slug, photoFile, license);
    setPortraitMsg(err ? err : "Portrait suggestion submitted for review. Approved portraits earn +10 points.");
    if (!err) setPhotoFile("");
  };

  const wall = (list: typeof pros, side: "positive" | "negative") => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <h3 style={{ color: side === "positive" ? "#15803d" : "#dc2626", margin: "0 0 10px" }}>
        {side === "positive" ? `👍 ${t("pros")}` : `👎 ${t("cons")}`} ({list.length})
      </h3>
      {list.length === 0 && <p style={{ color: "#9ca3af", fontSize: 13 }}>{t("noReasonsYet")}</p>}
      {list.map((p) => (
        <article key={p.id} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 10, background: "#fff" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            {p.anonymous ? <GhostAvatar size={24} /> : <UserAvatar name={p.author} size={24} />}
            <span style={{ fontWeight: 600, fontSize: 13 }}>{p.author}</span>
            <span style={{ fontSize: 12, color: "#9ca3af", marginLeft: "auto" }}>
              {new Date(p.createdAt).toLocaleDateString(lang === "zh-CN" || lang === "zh-TW" ? "zh-CN" : "en-US")}
            </span>
          </div>
          <p style={{ margin: "0 0 8px", fontSize: 14, lineHeight: 1.55 }}>
            {translated[p.id] && translations[p.id] ? translations[p.id] : p.text}
          </p>
          {translated[p.id] && translations[p.id] && (
            <p style={{ margin: "0 0 8px", fontSize: 12, color: "#6b7280" }}>Translated — original above in the post history.</p>
          )}
          {p.sourceUrl && (
            <p style={{ margin: "0 0 8px", fontSize: 12 }}>
              🔗 Source: <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">{p.sourceUrl}</a>
            </p>
          )}
          <div style={{ display: "flex", gap: 8, fontSize: 13, flexWrap: "wrap", alignItems: "center" }}>
            <button
              onClick={() => void doVote(p.id, 1)}
              style={{ ...voteBtn, background: p.myVote === 1 ? "#dcfce7" : "#fff", borderColor: p.myVote === 1 ? "#16a34a" : "#d1d5db" }}
            >
              👍 {p.likes}
            </button>
            <button
              onClick={() => void doVote(p.id, -1)}
              style={{ ...voteBtn, background: p.myVote === -1 ? "#fee2e2" : "#fff", borderColor: p.myVote === -1 ? "#dc2626" : "#d1d5db" }}
            >
              👎 {p.dislikes}
            </button>
            <button onClick={() => void doTranslate(p.id)} style={miniBtn}>
              🌐 {translated[p.id] ? t("showOriginal") : t("translate")}
            </button>
            <button onClick={() => void doReport(p.id)} style={miniBtn} title="Report this reason for owner review">
              🚩 {t("report")}
            </button>
          </div>
          <RebuttalThread reasonId={p.id} parentStance={p.stance} />
        </article>
      ))}
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", gap: 20, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <LeaderAvatar name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={leader.photoFile} size={120} grade={grade} />
          <RadarChart positive={leader.pros + pros.length} negative={leader.cons + cons.length} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 30, color: "#10233f" }}>{leaderName(leader, lang)}</h1>
          <p style={{ margin: "6px 0", color: "#374151" }}>
            {roleName(leader, lang)} · {countryName(leader, lang)}
          </p>
          <p style={{ margin: "6px 0", fontSize: 13, color: "#6b7280" }}>
            Portraits are public-domain / CC0 / CC BY Wikimedia Commons images only, or an initials card. Emblems are for identification only and do not imply endorsement.
          </p>
          {user && (
            <div style={{ marginTop: 12, border: "1px dashed #d1d5db", borderRadius: 10, padding: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Suggest a better portrait (Wikimedia Commons only, +10 points when approved)</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  value={photoFile}
                  onChange={(e) => setPhotoFile(e.target.value)}
                  placeholder="Commons file name, e.g. Portrait.jpg"
                  style={{ flex: 1, minWidth: 180, padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                />
                <select value={license} onChange={(e) => setLicense(e.target.value)} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}>
                  <option>Public domain</option>
                  <option>CC0</option>
                  <option>CC BY</option>
                  <option>CC BY-SA</option>
                </select>
                <button onClick={() => void submitPortrait()} style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
                  Submit
                </button>
              </div>
              {portraitMsg && <p style={{ fontSize: 13, margin: "6px 0 0" }}>{portraitMsg}</p>}
            </div>
          )}
        </div>
      </div>

      <Tags leaderSlug={leader.slug} />

      {/* PROS / CONS bar */}
      <div style={{ marginTop: 20, border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden" }}>
        <div style={{ display: "flex", height: 44 }}>
          <div style={{ width: `${share}%`, background: "#16a34a", color: "#fff", display: "flex", alignItems: "center", paddingLeft: 12, fontWeight: 700, fontSize: 14, minWidth: share === 0 ? 0 : 60 }}>
            👍 {t("pros")} {share}%
          </div>
          <div style={{ flex: 1, background: "#dc2626", color: "#fff", display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 12, fontWeight: 700, fontSize: 14 }}>
            {100 - share}% {t("cons")} 👎
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", fontSize: 13, background: "#f9fafb" }}>
          <span>Grade <b>{grade}</b> (by positive share)</span>
          <span>👍 +{leader.pros} · 👎 −{leader.cons} · {total} {t("votes")}</span>
        </div>
      </div>

      {SHOW_PAID_SURFACES && (
        <div style={{ marginTop: 16, border: "1px solid #e5e7eb", borderRadius: 10, padding: 14, background: "#f9fafb" }}>
          <b>Support-rate trends (Pro)</b>
          <p style={{ fontSize: 13, color: "#6b7280", margin: "6px 0 0" }}>
            30/90-day support-rate trends unlock with Pro. Current positive share: {share}%.
          </p>
        </div>
      )}

      {voteMsg && <p style={{ color: "#dc2626", fontSize: 13 }}>{voteMsg}</p>}
      {translateMsg && <p style={{ color: "#dc2626", fontSize: 13 }}>{translateMsg}</p>}
      {reportMsg && <p style={{ color: "#15803d", fontSize: 13 }}>{reportMsg}</p>}
      {!backendConfigured && (
        <p style={{ fontSize: 13, color: "#6b7280" }}>
          The live wall needs the backend connection. The leader list and seed counts above still work; posting, voting and follow-ups will be available once Supabase is connected.
        </p>
      )}

      {/* Debate walls: supporters left, opponents right, middle line */}
      <div style={{ display: "flex", gap: 0, marginTop: 24, alignItems: "flex-start" }}>
        {wall(pros, "positive")}
        <div style={{ width: 2, background: "#ef4444", alignSelf: "stretch", margin: "0 16px", flexShrink: 0 }} aria-hidden />
        {wall(cons, "negative")}
      </div>

      <PostComposer leader={leader} />
    </>
  );
}

const voteBtn: React.CSSProperties = {
  padding: "4px 10px", borderRadius: 999, border: "1px solid #d1d5db",
  background: "#fff", cursor: "pointer", fontSize: 13,
};

const miniBtn: React.CSSProperties = {
  padding: "4px 10px", borderRadius: 999, border: "1px solid #d1d5db",
  background: "#fff", cursor: "pointer", fontSize: 13, color: "#374151",
};
