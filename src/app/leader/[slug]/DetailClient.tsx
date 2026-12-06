// Opinion Wall — leader detail (client part).
// TWO-COLUMN layout (Muse v74): LEFT = large portrait, serif name,
// role + country + flag, Share to X, portrait disclaimer, portrait
// suggestion box, Public Perception Radar box, Style tags box.
// RIGHT = PROS/CONS bar, two-column walls, View All button, composer.
// EVERYTHING live: the bar, walls, radar and grade all come from the
// same live vote units (votesFromPosts over this leader's published
// reasons + endorsements) — the static seed numbers are never shown,
// so the bar and the walls can never disagree. With no votes the bar
// shows —% / "?" and the walls show their empty states.
// Follow-ups do not count toward PROS% / CONS%.

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Leader, gradeFromVotes, shareFromVotes, scoreFromVotes, subdivisionOf } from "@/data/leaders";
import { useApp, leaderName, countryName, titleName, votesFromPosts } from "@/lib/store";
import { LeaderPhoto, UserAvatar, GhostAvatar, FlagImg, DirectFlagImg } from "@/components/Avatar";
import PostComposer from "@/components/PostComposer";
import RadarChart from "@/components/RadarChart";
import Tags from "@/components/Tags";
import RebuttalThread from "@/components/RebuttalThread";
import { SHOW_PAID_SURFACES } from "@/lib/payments";

const WALL_PAGE = 10;

export default function DetailClient({ leader }: { leader: Leader }) {
  const { t, lang, posts, vote, loadLeaderData, user, suggestPortraitTo, translatePostText, translations, reportPost, backendConfigured } = useApp();
  const [translated, setTranslated] = useState<Record<string, boolean>>({});
  const [translateMsg, setTranslateMsg] = useState("");
  const [reportMsg, setReportMsg] = useState("");
  const [voteMsg, setVoteMsg] = useState("");
  const [photoFile, setPhotoFile] = useState("");
  const [license, setLicense] = useState("Public domain");
  const [portraitMsg, setPortraitMsg] = useState("");
  // Debate Plaza view (Muse v74): the View All button opens the plaza
  // (in-place state, no route change) instead of expanding the walls.
  // Detail walls always show the top 10 per side.
  const [debateOpen, setDebateOpen] = useState(false);

  useEffect(() => { void loadLeaderData(leader.slug); }, [leader.slug, loadLeaderData]);

  const mine = useMemo(() => posts.filter((p) => p.leaderSlug === leader.slug), [posts, leader.slug]);
  const { pos, neg } = useMemo(() => votesFromPosts(mine), [mine]);
  const total = pos + neg;
  const share = shareFromVotes(pos, neg);
  const grade = gradeFromVotes(pos, neg);
  // Subdivision flag (Muse v74): US flag first, state/city flag second.
  const subdiv = subdivisionOf(leader);
  const score = scoreFromVotes(pos, neg);
  const pros = mine.filter((p) => p.stance === "positive");
  const cons = mine.filter((p) => p.stance === "negative");
  const totalPosts = pros.length + cons.length;

  const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(leader.nameEn.replace(/ /g, "_"))}`;
  const commonsUrl = leader.photoFile
    ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(leader.photoFile)}`
    : null;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${leader.nameEn} — PROS vs CONS on Opinion Wall`)}&url=${encodeURIComponent(`https://opinionwall.net/leader/${leader.slug}/`)}`;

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

  const postCard = (p: (typeof pros)[number]) => (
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
          {p.sourceType ? ` (${p.sourceType})` : ""}
        </p>
      )}
      {p.dims?.length ? (
        <p style={{ margin: "0 0 8px", fontSize: 12 }}>
          {p.dims.map((d) => (
            <span key={d} style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, border: "1px solid #d1d5db", marginRight: 6, color: "#374151" }}>{d}</span>
          ))}
        </p>
      ) : null}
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
  );

  const wallBox = (list: typeof pros, side: "positive" | "negative", showAll = false) => {
    const shown = showAll ? list : list.slice(0, WALL_PAGE);

  return (
      <div style={{ flex: 1, minWidth: 0, border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
        <div style={{
          padding: "10px 12px", fontWeight: 700, fontSize: 14,
          background: side === "positive" ? "#f0fdf4" : "#fef2f2",
          color: side === "positive" ? "#15803d" : "#dc2626",
          borderBottom: "1px solid #e5e7eb",
        }}>
          {side === "positive"
            ? `👍 ${t("wallPositive").replace("{n}", String(pros.length))}`
            : `👎 ${t("wallNegative").replace("{n}", String(cons.length))}`}
        </div>
        <div style={{ padding: 12 }}>
          {list.length === 0 && (
            <p style={{ color: "#9ca3af", fontSize: 13, margin: 0 }}>
              {side === "positive" ? t("noPositiveYet") : t("noNegativeYet")}
            </p>
          )}
          {shown.map(postCard)}
        </div>
      </div>
    );
  };

    // PROS/CONS bar with the center grade circle — shared by the detail
  // page and the Debate Plaza (Li asked for the green/red bar and the
  // center rating at the top of the plaza too).
  const prosConsBar = (
    <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", padding: "14px 16px", gap: 12 }}>
        <div style={{ flex: 1, textAlign: "left", fontWeight: 700, color: "#15803d", fontSize: 15 }}>
          👍 {t("pros")} · {total === 0 ? "—%" : `${share}%`}
        </div>
        <div style={{ textAlign: "center", flexShrink: 0 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#111827", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 800, margin: "0 auto" }}>
            {grade}
          </div>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>{t("overall")}</div>
        </div>
        <div style={{ flex: 1, textAlign: "right", fontWeight: 700, color: "#dc2626", fontSize: 15 }}>
          {total === 0 ? "—%" : `${100 - share}%`} · {t("cons")} 👎
        </div>
      </div>
      <div style={{ height: 8, display: "flex", background: "#f3f4f6" }}>
        <div style={{ width: `${share}%`, background: "#16a34a", transition: "width .3s" }} />
        <div style={{ flex: 1, background: total === 0 ? "#e5e7eb" : "#dc2626" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "8px 12px", fontSize: 13, background: "#f9fafb" }}>
        {total === 0 ? (
          <span style={{ color: "#6b7280" }}>{t("prosConsNoVotes")}</span>
        ) : (
          <>
            <span>{t("gradeLabel")} <b>{grade}</b> · {t("sortPositiveShare")}: {share}%</span>
            <span>👍 +{pos} · 👎 −{neg} · {total} {t("votes")} · {t("scoreWord")} {score > 0 ? `+${score}` : score}</span>
          </>
        )}
      </div>
    </div>
  );

  // Debate Plaza (Muse v74, in-place state, no route): opened by the
  // View All button. Green/red bar + center rating on top, then the
  // two-column arena — supporters left, opponents right — with a red
  // center line. The arena (headers + line) renders even with 0 posts,
  // so the page is never an empty box.
  if (debateOpen) {
    return (
      <>
        <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
          <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>{t("home")}</Link>
          {" › "}
          <span>{countryName(leader, lang)}</span>
          {" › "}
          <button type="button" onClick={() => setDebateOpen(false)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "#2563eb", fontSize: 13 }}>
            {leaderName(leader, lang)}
          </button>
          {" › "}
          <span style={{ color: "#111827", fontWeight: 600 }}>{t("debatePlaza")}</span>
        </nav>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <h1 style={{ fontFamily: "'Noto Serif SC', 'Songti SC', 'SimSun', serif", fontSize: 24, fontWeight: 900, margin: 0, color: "#10233f" }}>{t("debatePlaza")}</h1>
          <span style={{ fontSize: 13, color: "#6b7280" }}>{t("postsInTotal").replace("{n}", String(totalPosts))}</span>
        </div>
        <div style={{ marginTop: 16 }}>{prosConsBar}</div>
        <div style={{ position: "relative", marginTop: 20 }}>
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, background: "#dc2626", opacity: 0.4, transform: "translateX(-50%)" }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {wallBox(pros, "positive", true)}
            {wallBox(cons, "negative", true)}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}
        <span>{countryName(leader, lang)}</span>
        {" › "}
        <span style={{ color: "#111827", fontWeight: 600 }}>{leaderName(leader, lang)}</span>
      </nav>

      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* LEFT column: photo, identity, radar, tags */}
        <div style={{ flex: "0 1 300px", minWidth: 260, maxWidth: "100%" }}>
          <LeaderPhoto name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={leader.photoFile} grade={grade} posShare={share} totalVotes={total} imgWidth={960} />
          <h1 className="ow-serif" style={{ margin: "12px 0 0", fontSize: 28, color: "#10233f", lineHeight: 1.2 }}>
            {leaderName(leader, lang)}
          </h1>
          {/* Muse v74 title line: short office label + country, flag
              immediately right of the text (24×40). The whole row never
              wraps — the US flag + state/city flag stay on ONE line with
              the title (Li, 2026-12-06). */}
          <p style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "nowrap", margin: "6px 0", color: "#374151", fontSize: 14 }}>
            <span style={{ whiteSpace: "nowrap" }}>{titleName(leader, lang)}</span>
            <FlagImg code={leader.countryCode} width={40} height={24} ring alt={countryName(leader, lang)} />
            {subdiv?.kind === "state" ? (
              <FlagImg code={subdiv.code} width={40} height={24} ring alt={subdiv.code} />
            ) : subdiv?.kind === "city" ? (
              <DirectFlagImg src={subdiv.src} alt={subdiv.name} />
            ) : null}
          </p>
          <a
            href={xHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", textDecoration: "none", fontSize: 14, fontWeight: 600 }}
          >
            Share to <span style={{ fontSize: 17, fontWeight: 800 }}>X</span>
          </a>
          <p style={{ fontSize: 13, color: "#6b7280", margin: "12px 0 0", lineHeight: 1.6 }}>
            {t("portraitDisclaimer")}
          </p>
          <p style={{ fontSize: 13, margin: "6px 0 0" }}>
            <a href={wikiUrl} target="_blank" rel="noopener noreferrer">Wikipedia</a>
            {commonsUrl && (
              <> · <a href={commonsUrl} target="_blank" rel="noopener noreferrer">Public domain</a></>
            )}
          </p>

          {user && (
            <div style={{ marginTop: 12, border: "1px dashed #d1d5db", borderRadius: 10, padding: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{t("suggestPortraitTitle")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  value={photoFile}
                  onChange={(e) => setPhotoFile(e.target.value)}
                  placeholder={t("portraitFilePlaceholder")}
                  style={{ flex: 1, minWidth: 180, padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                />
                <select value={license} onChange={(e) => setLicense(e.target.value)} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}>
                  <option>Public domain</option>
                  <option>CC0</option>
                  <option>CC BY</option>
                  <option>CC BY-SA</option>
                </select>
                <button onClick={() => void submitPortrait()} style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
                  {t("submit")}
                </button>
              </div>
              {portraitMsg && <p style={{ fontSize: 13, margin: "6px 0 0" }}>{portraitMsg}</p>}
            </div>
          )}

          <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 12, marginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
              <b style={{ color: "#10233f", fontSize: 14, whiteSpace: "nowrap" }}>{t("radarTitle")}</b>
              <span style={{ fontSize: 11, color: "#6b7280", whiteSpace: "nowrap" }}>{t("radarNeutral")}</span>
            </div>
            <RadarChart positive={pos} negative={neg} />
          </div>

          <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 12, marginTop: 16 }}>
            <Tags leaderSlug={leader.slug} />
          </div>
        </div>

        {/* RIGHT column: PROS/CONS bar, walls, View All, composer */}
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          {prosConsBar}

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
              The live wall needs the backend connection. The leader list still works; posting, voting and follow-ups will be available once Supabase is connected.
            </p>
          )}

          <div style={{ display: "flex", gap: 12, marginTop: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
            {wallBox(pros, "positive")}
            {wallBox(cons, "negative")}
          </div>

          <div style={{ marginTop: 16 }}>
            <button
              onClick={() => setDebateOpen(true)}
              style={{ display: "block", width: "100%", padding: "12px 24px", borderRadius: 999, border: "none", background: "#111827", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}
            >
              {t("viewAllPosts").replace("{n}", String(totalPosts))}
            </button>
          </div>

          <PostComposer leader={leader} />
        </div>
      </div>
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
