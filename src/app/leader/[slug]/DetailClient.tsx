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
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Leader, gradeFromVotes, shareFromVotes, scoreFromVotes, subdivisionOf, subdivName } from "@/data/leaders";
import { useApp, countryName, titleName, votesFromPosts, dimVotesFromPosts } from "@/lib/store";
import { removeLeader, translateRole } from "@/lib/supabase";
import { LeaderPhoto, UserAvatar, GhostAvatar, FlagImg, DirectFlagImg, GRADE_COLOR } from "@/components/Avatar";
import LeaderName from "@/components/LeaderName";
import PostComposer, { RebuttalTarget } from "@/components/PostComposer";
import PostEditForm from "@/components/PostEditForm";
import RadarChart, { DIM_KEY } from "@/components/RadarChart";
import Tags from "@/components/Tags";
import StanceIcon from "@/components/StanceIcon";
import RebuttalThread from "@/components/RebuttalThread";
import { SHOW_PAID_SURFACES } from "@/lib/payments";
import { taiwanBlackoutNow, isTaiwanLeader } from "@/lib/blackout";

const WALL_PAGE = 10;

export default function DetailClient({ leader }: { leader: Leader }) {
  const { t, lang, posts, vote, loadLeaderData, leaderPhotos, user, translatePostText, translations, reportPost, backendConfigured, editPost, deletePost, allLeaders, leaderWallLoaded, leaderWallFailed } = useApp();
  // D02 (2026-12-10): the wall is unknown until the fetch finishes —
  // never render a 0-post wall for data that hasn't loaded yet.
  const wallReady = leaderWallLoaded[leader.slug] === true;
  const wallFailed = leaderWallFailed[leader.slug] === true;
  // Role edits from /admin (migration 0019) live in the DB; the static
  // prop still carries the roster role, so prefer the merged store
  // leader (DB role wins) for the title. Identical to the prop unless
  // an admin role edit exists for this slug.
  const displayLeader = useMemo(
    () => allLeaders.find((l) => l.slug === leader.slug) || leader,
    [allLeaders, leader],
  );
  const router = useRouter();
  const [translated, setTranslated] = useState<Record<string, boolean>>({});
  const [translateMsg, setTranslateMsg] = useState("");
  // Bio (title line) translation (Li, 2026-12-07): the title is
  // English for every non-Chinese UI language, so other languages get
  // Title-line translation (Li, 2026-12-07/08): the title auto-translates
  // into the current UI language on display (cached per leader per
  // language, like post translation). No button — Li removed it
  // 2026-12-08 once auto-translation landed. Text map keyed
  // `${slug}:${lang}`.
  const [titleTransText, setTitleTransText] = useState<Record<string, string>>({});
  const [titleTransError, setTitleTransError] = useState("");
  const titleTransKey = `${leader.slug}:${lang}`;
  const titleNeedsTranslate = lang !== "en" && lang !== "zh-CN" && lang !== "zh-TW";
  const [reportMsg, setReportMsg] = useState("");
  const [voteMsg, setVoteMsg] = useState("");
  // Debate Plaza view (Muse v74): the View All button opens the plaza
  // (in-place state, no route change) instead of expanding the walls.
  // Detail walls always show the top 10 per side.
  const [debateOpen, setDebateOpen] = useState(false);
  // Plaza pagination: 10 posts per side per page (20 posts per load).
  // Reset to the first page every time the plaza is opened.
  const [plazaShown, setPlazaShown] = useState(WALL_PAGE);
  // Quote-Rebuttal (Li, 2026-12-06): the post being rebutted right now
  // (drives the composer), the Option-A filter (one wall narrowed to the
  // rebuttals of a single post), and the post to flash-highlight.
  const [rebutting, setRebutting] = useState<RebuttalTarget | null>(null);
  const [rebuttalFilter, setRebuttalFilter] = useState<{ targetId: string; targetAuthor: string; side: "positive" | "negative" } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  // Collapse + label (Li, 2026-12-06): which collapsed posts the reader
  // has opened with the Show button (per-post, session-only).
  const [expandedCollapsed, setExpandedCollapsed] = useState<Record<string, boolean>>({});
  // Edit/delete your own posts (Li, 2026-12-06): the post being edited
  // inline, the post awaiting delete confirmation, and in-flight state.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  // Delete-result rule (Li, 2026-12-07): every delete shows an explicit
  // result line, not just a disappearing post.
  const [deleteMsg, setDeleteMsg] = useState("");
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const composerRef = useRef<HTMLDivElement | null>(null);
  const highlightTimer = useRef<number | null>(null);

  useEffect(() => { void loadLeaderData(leader.slug); }, [leader.slug, loadLeaderData]);

  const mine = useMemo(() => posts.filter((p) => p.leaderSlug === leader.slug), [posts, leader.slug]);
  const { pos, neg } = useMemo(() => votesFromPosts(mine), [mine]);
  const dimVotes = useMemo(() => dimVotesFromPosts(mine), [mine]);
  const total = pos + neg;
  const share = shareFromVotes(pos, neg);
  const grade = gradeFromVotes(pos, neg);
  // Subdivision flag (Muse v74): US flag first, state/city flag second.
  const subdiv = subdivisionOf(leader);

  // Breadcrumb country link: regular countries go to the homepage
  // filtered by country code; Global/Regional orgs go to the homepage
  // filtered by org name. (Li, 2026-12-06: the country in the
  // breadcrumb must be a link, like Home.)
  const countryHref =
    leader.continent === "Global" || leader.continent === "Regional"
      ? `/?org=${encodeURIComponent(leader.countryEn)}`
      : `/?country=${leader.countryCode}`;
  const score = scoreFromVotes(pos, neg);
  // Taiwan election blackout (Li, 2026-12-09): during the blackout the
  // aggregated ratings for Republic of China (Taiwan) leaders are hidden
  // — PROS/CONS bar, grade, radar, wall counts. Individual posts stay.
  const blackout = taiwanBlackoutNow();
  const ratingHidden = blackout && isTaiwanLeader(leader.countryCode);
  // Posts are ordered by like count, most-liked first (Li, 2026-12-06) —
  // ties fall back to newest first. Applies to both the detail walls and
  // the Debate Plaza, which share these lists.
  const byLikesDesc = (a: (typeof mine)[number], b: (typeof mine)[number]) =>
    b.likes - a.likes || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  const pros = useMemo(() => mine.filter((p) => p.stance === "positive").sort(byLikesDesc), [mine]);
  const cons = useMemo(() => mine.filter((p) => p.stance === "negative").sort(byLikesDesc), [mine]);
  const totalPosts = pros.length + cons.length;
  // Quote-Rebuttal helpers. A rebuttal always crosses camps, so the
  // rebuttal count of a post is the number of posts whose rebuttingId
  // points at it (all of them live in the opposite wall).
  const rebuttalCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const post of mine) if (post.rebuttingId) m[post.rebuttingId] = (m[post.rebuttingId] || 0) + 1;
    return m;
  }, [mine]);
  const snippet = (text: string, n: number) => (text.length > n ? `${text.slice(0, n)}…` : text);
  // Collapse label text (Li, 2026-12-06): the label shown on a collapsed
  // post's warning bar. Defaults to "unsubstantiated" when the label is
  // missing (e.g. a row written before the collapse columns existed).
  const collapseLabelText = (label?: string | null) =>
    label === "vulgar" ? t("collapseVulgar")
      : label === "personal_attack" ? t("collapsePersonalAttack")
      : label === "graphic" ? t("collapseGraphic")
      : t("collapseUnsubstantiated");
  const scrollToPost = (id: string) => {
    const el = cardRefs.current[id];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(id);
    if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 1500);
  };
  const startRebuttal = (post: (typeof mine)[number]) => {
    // Close the plaza first (the composer lives on the detail page).
    setDebateOpen(false);
    setRebuttalFilter(null);
    setRebutting({ id: post.id, author: post.author, snippet: snippet(post.text, 30), stance: post.stance });
    window.setTimeout(() => composerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };

  const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(leader.nameEn.replace(/ /g, "_"))}`;
  // DB portrait (Li, 2026-12-07): when the DB row carries an APPROVED
  // portrait — any license, not only AI-generated — show it INSTEAD of
  // the static seed photo, and credit the contributor under the
  // portrait. Before this change only AI-generated DB portraits showed,
  // so an approved PD/CC upload stayed invisible after approval.
  const dbPhoto = leaderPhotos[leader.slug];
  const showDbPhoto = !!dbPhoto && !!dbPhoto.photoUrl;
  const displayPhotoFile = showDbPhoto ? (dbPhoto!.photoUrl as string) : leader.photoFile;
  const commonsUrl = !showDbPhoto && displayPhotoFile
    ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(displayPhotoFile)}`
    : null;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${leader.nameEn} — PROS vs CONS on Opinion Wall`)}&url=${encodeURIComponent(`https://opinionwall.net/leader/${leader.slug}/`)}`;

  const doVote = async (postId: string, dir: 1 | -1) => {
    setVoteMsg("");
    const err = await vote(postId, dir);
    if (err) setVoteMsg(err);
  };

  const doTranslate = async (postId: string) => {
    setTranslateMsg("");
    // Toggle state is per (post, language), like the translation cache
    // (Li, 2026-12-07): keyed by postId alone, the button still read
    // "Show original" after switching UI language while the post showed
    // the English original — one stale extra click to get back to
    // "Translate". The key below matches the cache key in store.tsx.
    const key = `${postId}:${lang}`;
    if (translated[key]) { setTranslated((m) => ({ ...m, [key]: false })); return; }
    const res = await translatePostText(postId);
    if (res.error) { setTranslateMsg(res.error); return; }
    setTranslated((m) => ({ ...m, [key]: true }));
  };

  // Bio (title line) translation (Li, 2026-12-07): translate the
  // title as displayed into the current UI language. The source is
  // the English title, or the original-language role when no English
  // role exists yet (sparse figure — titleName already falls back to
  // it). On failure the original stays and the error is shown once.
  const doTranslateTitle = async () => {
    setTitleTransError("");
    if (titleTransText[titleTransKey]) return;
    const source = titleName(displayLeader, lang);
    const sourceLang = displayLeader.roleEn ? "en" : "zh-CN";
    const res = await translateRole(leader.slug, source, sourceLang, lang);
    if (!res.ok) { setTitleTransError(res.error); return; }
    if (res.data?.error || !res.data?.text) {
      setTitleTransError(res.data?.error || "Translation failed.");
      return;
    }
    setTitleTransText((m) => ({ ...m, [titleTransKey]: res.data!.text! }));
  };

  // Auto-translate the title on display (Li, 2026-12-08: the position
  // must show in Japanese/Korean/other languages too). No button —
  // the title translates itself when the page opens.
  useEffect(() => {
    if (!titleNeedsTranslate) return;
    if (titleTransText[titleTransKey]) return;
    void doTranslateTitle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leader.slug, lang]);

  const doReport = async (postId: string) => {
    setReportMsg("");
    const err = await reportPost(postId, "Reported from leader page");
    setReportMsg(err ? err : "Reported — the owner will review it. Thank you.");
  };

  // Edit/delete your own posts (Li, 2026-12-06): save runs the store
  // editPost (collapse re-check + RPC); delete asks first, then runs
  // the store deletePost and the card disappears.
  const doSaveEdit = async (postId: string, stance: "positive" | "negative", text: string, sourceUrl: string, sourceType: string) => {
    setEditBusy(true);
    setEditError("");
    const res = await editPost(postId, stance, text, sourceUrl, sourceType, leader.slug);
    setEditBusy(false);
    if (!res.ok) { setEditError(res.error || "Could not save the edit."); return; }
    setEditingId(null);
  };

  const doDeletePost = async (postId: string) => {
    setDeleteBusy(true);
    setDeleteError("");
    setDeleteMsg("");
    const res = await deletePost(postId);
    setDeleteBusy(false);
    if (!res.ok) { setDeleteError(res.error || "Could not delete the post."); return; }
    setConfirmDeleteId(null);
    setDeleteMsg(t("deletePostDone"));
  };


  const postCard = (p: (typeof pros)[number]) => {
    const target = p.rebuttingId ? mine.find((q) => q.id === p.rebuttingId) : undefined;
    const nRebuttals = rebuttalCounts[p.id] || 0;
    // Collapse + label (Li, 2026-12-06): a collapsed post shows only a
    // warning bar with its label and a Show button (like X sensitive
    // content) — no post text, source, or votes until the reader opens
    // it with one click. The post still counts as a vote (votesFromPosts
    // counts it regardless of the collapsed rendering).
    if (p.collapsed && !expandedCollapsed[p.id]) {
      // Unsourced-allegation bar (Li, 2026-12-06): a missing label
      // defaults to "unsubstantiated" (same as collapseLabelText).
      const isUnsourced = !p.collapseLabel || p.collapseLabel === "unsubstantiated";
      return (
        <article
          key={p.id}
          ref={(el) => { cardRefs.current[p.id] = el; }}
          style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 10, background: "#f9fafb" }}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 16, lineHeight: 1 }}>⚠️</span>
            {isUnsourced ? (
              <>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{t("collapseUnsourcedBar")}</span>
                <button
                  type="button"
                  onClick={() => setExpandedCollapsed((m) => ({ ...m, [p.id]: true }))}
                  style={{ marginLeft: "auto", padding: "6px 14px", borderRadius: 999, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                >
                  {t("collapseExpand")}
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{t("collapseHidden")}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>· {collapseLabelText(p.collapseLabel)}</span>
                <button
                  type="button"
                  onClick={() => setExpandedCollapsed((m) => ({ ...m, [p.id]: true }))}
                  style={{ marginLeft: "auto", padding: "6px 14px", borderRadius: 999, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                >
                  {t("collapseShow")}
                </button>
              </>
            )}
          </div>
          {/* Edit/delete your own posts (Li, 2026-12-06): the owner can
              edit or delete a collapsed post without opening it first. */}
          {p.isMine && (
            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button type="button" onClick={() => { setConfirmDeleteId(null); setEditError(""); setEditingId(p.id); }} style={miniBtn}>✏️ {t("editPost")}</button>
              <button type="button" onClick={() => { setEditingId(null); setDeleteError(""); setConfirmDeleteId(p.id); }} style={{ ...miniBtn, color: "#dc2626", borderColor: "#fca5a5" }}>🗑️ {t("deletePost")}</button>
            </div>
          )}
          {editingId === p.id && (
            <PostEditForm
              initialText={p.text}
              initialSourceUrl={p.sourceUrl}
              busy={editBusy}
              error={editError}
              onSave={(text, sourceUrl, sourceType) => void doSaveEdit(p.id, p.stance, text, sourceUrl, sourceType)}
              onCancel={() => { setEditingId(null); setEditError(""); }}
            />
          )}
          {confirmDeleteId === p.id && (
            <div style={{ marginTop: 10, border: "1px solid #fecaca", background: "#fef2f2", borderRadius: 8, padding: "10px 12px", fontSize: 13 }}>
              <div style={{ fontWeight: 700, color: "#991b1b" }}>{t("deleteConfirmTitle")}</div>
              <p style={{ margin: "4px 0 10px", color: "#6b7280" }}>{t("deleteConfirmText")}</p>
              {deleteError && <p style={{ fontSize: 13, color: "#dc2626", margin: "0 0 8px" }}>{deleteError}</p>}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" disabled={deleteBusy} onClick={() => void doDeletePost(p.id)} style={{ padding: "6px 16px", borderRadius: 8, border: "none", background: deleteBusy ? "#9ca3af" : "#dc2626", color: "#fff", fontSize: 13, fontWeight: 700, cursor: deleteBusy ? "not-allowed" : "pointer" }}>{t("deletePost")}</button>
                <button type="button" disabled={deleteBusy} onClick={() => { setConfirmDeleteId(null); setDeleteError(""); }} style={{ padding: "6px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: 13, fontWeight: 600, cursor: deleteBusy ? "not-allowed" : "pointer" }}>{t("cancelEdit")}</button>
              </div>
            </div>
          )}
        </article>
      );
    }
    return (
    <article
      key={p.id}
      ref={(el) => { cardRefs.current[p.id] = el; }}
      style={{
        border: highlightId === p.id ? "2px solid #dc2626" : "1px solid #e5e7eb",
        borderRadius: 10, padding: 12, marginBottom: 10,
        background: highlightId === p.id ? "#fef2f2" : "#fff",
        transition: "border-color .3s, background .3s",
      }}
    >
      {/* Quote header (Quote-Rebuttal): this post rebuts another post.
          Clicking it scrolls to the target and flashes it for 1.5s.
          If the target was deleted, the header shows "Original post
          deleted" instead (rebutting_deleted, Li 2026-12-06). */}
      {target && (
        <button
          type="button"
          onClick={() => scrollToPost(target.id)}
          title={t("rebuttingJumpTitle")}
          style={{ display: "block", width: "100%", textAlign: "left", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "8px 10px", fontSize: 13, lineHeight: 1.5, color: "#374151", cursor: "pointer", marginBottom: 8 }}
        >
          {t("rebuttingLabel").replace("{author}", target.author).replace("{text}", snippet(target.text, 60))}
        </button>
      )}
      {!target && p.rebuttingDeleted && (
        <div style={{ display: "block", width: "100%", boxSizing: "border-box", background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", fontSize: 13, lineHeight: 1.5, color: "#9ca3af", marginBottom: 8 }}>
          ↪ {t("rebuttalTargetDeleted")}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
        {p.anonymous ? <GhostAvatar size={24} /> : <UserAvatar name={p.author} size={24} />}
        <span style={{ fontWeight: 600, fontSize: 13 }}>{p.author}</span>
        {p.editedAt ? <span style={{ fontSize: 11, color: "#9ca3af" }}>· {t("editedLabel")}</span> : null}
        <span style={{ fontSize: 12, color: "#9ca3af", marginLeft: "auto" }}>
          {new Date(p.createdAt).toLocaleDateString(lang === "zh-CN" || lang === "zh-TW" ? "zh-CN" : "en-US")}
        </span>
        {/* Unsourced tag (Li, 2026-12-06): an expanded unsubstantiated
            post keeps a small grey "Unsourced" tag at the top-right. */}
        {p.collapsed && (!p.collapseLabel || p.collapseLabel === "unsubstantiated") && (
          <span style={{ fontSize: 11, color: "#6b7280", background: "#f3f4f6", border: "1px solid #e5e7eb", borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{t("unsourcedTag")}</span>
        )}
      </div>
      {editingId === p.id ? (
        <PostEditForm
          initialText={p.text}
          initialSourceUrl={p.sourceUrl}
          busy={editBusy}
          error={editError}
          onSave={(text, sourceUrl, sourceType) => void doSaveEdit(p.id, p.stance, text, sourceUrl, sourceType)}
          onCancel={() => { setEditingId(null); setEditError(""); }}
        />
      ) : (
      <p style={{ margin: "0 0 8px", fontSize: 14, lineHeight: 1.55 }}>
        {translated[`${p.id}:${lang}`] && translations[`${p.id}:${lang}`] ? translations[`${p.id}:${lang}`] : p.text}
      </p>
      )}
      {translated[`${p.id}:${lang}`] && translations[`${p.id}:${lang}`] && (
        <p style={{ margin: "0 0 8px", fontSize: 12, color: "#6b7280" }}>{t("translatedNote")}</p>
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
            <span key={d} style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, border: "1px solid #d1d5db", marginRight: 6, color: "#374151" }}>{DIM_KEY[d] ? t(DIM_KEY[d]) : d}</span>
          ))}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: 8, fontSize: 13, flexWrap: "wrap", alignItems: "center" }}>
        <button
          onClick={() => void doVote(p.id, 1)}
          style={{ ...voteBtn, background: p.myVote === 1 ? "#dcfce7" : "#fff", borderColor: p.myVote === 1 ? "#16a34a" : "#d1d5db" }}
        >
          <StanceIcon stance="positive" size={20} /> {p.likes}
        </button>
        <button
          onClick={() => void doVote(p.id, -1)}
          style={{ ...voteBtn, background: p.myVote === -1 ? "#fee2e2" : "#fff", borderColor: p.myVote === -1 ? "#dc2626" : "#d1d5db" }}
        >
          <StanceIcon stance="negative" size={20} /> {p.dislikes}
        </button>
        <button onClick={() => void doTranslate(p.id)} style={miniBtn}>
          🌐 {translated[`${p.id}:${lang}`] ? t("showOriginal") : t("translate")}
        </button>
        <button onClick={() => void doReport(p.id)} style={miniBtn} title="Report this reason for owner review">
          🚩 {t("report")}
        </button>
        <button onClick={() => startRebuttal(p)} style={{ ...miniBtn, color: "#dc2626", borderColor: "#fca5a5" }} title={t("rebutButtonTitle")}>
          {t("rebutButton")}
        </button>
        {/* Edit/delete your own posts (Li, 2026-12-06): only the owner
            sees these. Edit changes text + source only — the stance
            (the vote) cannot change. */}
        {p.isMine && (
          <>
            <button onClick={() => { setConfirmDeleteId(null); setEditError(""); setEditingId(editingId === p.id ? null : p.id); }} style={miniBtn}>
              ✏️ {t("editPost")}
            </button>
            <button onClick={() => { setEditingId(null); setDeleteError(""); setConfirmDeleteId(confirmDeleteId === p.id ? null : p.id); }} style={{ ...miniBtn, color: "#dc2626", borderColor: "#fca5a5" }}>
              🗑️ {t("deletePost")}
            </button>
          </>
        )}
      </div>
      {/* Delete confirmation (Li, 2026-12-06): the post disappears with
          its vote; a rebuttal quoting it survives with no quote header. */}
      {confirmDeleteId === p.id && (
        <div style={{ marginTop: 10, border: "1px solid #fecaca", background: "#fef2f2", borderRadius: 8, padding: "10px 12px", fontSize: 13 }}>
          <div style={{ fontWeight: 700, color: "#991b1b" }}>{t("deleteConfirmTitle")}</div>
          <p style={{ margin: "4px 0 10px", color: "#6b7280" }}>{t("deleteConfirmText")}</p>
          {deleteError && <p style={{ fontSize: 13, color: "#dc2626", margin: "0 0 8px" }}>{deleteError}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={deleteBusy} onClick={() => void doDeletePost(p.id)} style={{ padding: "6px 16px", borderRadius: 8, border: "none", background: deleteBusy ? "#9ca3af" : "#dc2626", color: "#fff", fontSize: 13, fontWeight: 700, cursor: deleteBusy ? "not-allowed" : "pointer" }}>{t("deletePost")}</button>
            <button type="button" disabled={deleteBusy} onClick={() => { setConfirmDeleteId(null); setDeleteError(""); }} style={{ padding: "6px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: 13, fontWeight: 600, cursor: deleteBusy ? "not-allowed" : "pointer" }}>{t("cancelEdit")}</button>
          </div>
        </div>
      )}
      {/* Rebuttal tracker: how many opposite-camp posts rebut this one.
          Clicking it narrows the opposite wall to just those rebuttals. */}
      {nRebuttals > 0 && (
        <button
          type="button"
          onClick={() => setRebuttalFilter({ targetId: p.id, targetAuthor: p.author, side: p.stance === "positive" ? "negative" : "positive" })}
          style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 8, padding: "3px 10px", borderRadius: 999, border: "1px solid #fca5a5", background: "#fef2f2", color: "#dc2626", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
        >
          {nRebuttals === 1 ? t("rebuttalBadgeOne") : t("rebuttalBadgeMany").replace("{n}", String(nRebuttals))}
        </button>
      )}
      <RebuttalThread reasonId={p.id} parentStance={p.stance} />
    </article>
    );
  };

  const wallBox = (list: typeof pros, side: "positive" | "negative", limit = WALL_PAGE) => {
    // Option A (Quote-Rebuttal filter): when a ⚔️ N Rebuttals badge was
    // clicked, this wall narrows to only the posts rebutting that target.
    const filterActive = rebuttalFilter !== null && rebuttalFilter.side === side;
    const filtered = filterActive ? list.filter((q) => q.rebuttingId === rebuttalFilter.targetId) : list;
    const shown = filtered.slice(0, limit);

  return (
      <div style={{ flex: 1, minWidth: 0, border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
        <div style={{
          padding: "10px 12px", fontWeight: 700, fontSize: 14,
          background: side === "positive" ? "#f0fdf4" : "#fef2f2",
          color: side === "positive" ? "#15803d" : "#dc2626",
          borderBottom: "1px solid #e5e7eb",
        }}>
          {side === "positive"
            ? (<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><StanceIcon stance="positive" size={28} /> {ratingHidden || !wallReady ? t("pros") : t("wallPositive").replace("{n}", String(pros.length))}</span>)
            : (<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><StanceIcon stance="negative" size={28} /> {ratingHidden || !wallReady ? t("cons") : t("wallNegative").replace("{n}", String(cons.length))}</span>)}
        </div>
        {filterActive && (
          <button
            type="button"
            onClick={() => setRebuttalFilter(null)}
            style={{ display: "block", width: "100%", textAlign: "left", background: "#fef2f2", border: "none", borderBottom: "1px solid #fecaca", padding: "8px 12px", fontSize: 13, fontWeight: 600, color: "#dc2626", cursor: "pointer" }}
          >
            {t("rebuttalFilterBanner").replace("{author}", rebuttalFilter.targetAuthor).replace("{n}", String(filtered.length)).replace("{side}", side === "positive" ? t("pros") : t("cons"))}
          </button>
        )}
        <div style={{ padding: 12 }}>
          {/* D02: before the wall fetch finishes, show loading — never
              a "no posts yet" box for unknown data. On fetch failure
              offer a retry instead of an empty wall. */}
          {!wallReady && !filterActive && (
            <div style={{ border: "1px dashed #d1d5db", borderRadius: 8, padding: "12px" }}>
              {wallFailed ? (
                <button
                  type="button"
                  onClick={() => void loadLeaderData(leader.slug)}
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "#dc2626", fontSize: 13, fontWeight: 600, textAlign: "left" }}
                >
                  {t("wallLoadFailed")}
                </button>
              ) : (
                <p style={{ color: "#9ca3af", fontSize: 13, margin: 0 }}>{t("loading")}</p>
              )}
            </div>
          )}
          {wallReady && filtered.length === 0 && (
            <div style={{ border: "1px dashed #d1d5db", borderRadius: 8, padding: "12px" }}>
              <p style={{ color: "#9ca3af", fontSize: 13, margin: 0 }}>
                {filterActive
                  ? t("rebuttalFilterEmpty").replace("{author}", rebuttalFilter.targetAuthor)
                  : side === "positive" ? t("noPositiveYet") : t("noNegativeYet")}
              </p>
            </div>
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
        <div style={{ flex: 1, textAlign: "left", fontWeight: 700, color: "#15803d", fontSize: 15, display: "flex", alignItems: "center", gap: 6 }}>
          <StanceIcon stance="positive" size={28} /> {t("pros")} · {total === 0 ? "—%" : `${share}%`}
        </div>
        <div style={{ textAlign: "center", flexShrink: 0 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: GRADE_COLOR[grade] || "#111827", color: grade === "A+" ? "#111827" : "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: grade === "S" ? 30 : 26, fontWeight: 800, margin: "0 auto" }}>
            {grade}
          </div>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>{t("overall")}</div>
        </div>
        <div style={{ flex: 1, textAlign: "right", fontWeight: 700, color: "#dc2626", fontSize: 15, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
          {total === 0 ? "—%" : `${100 - share}%`} · {t("cons")} <StanceIcon stance="negative" size={28} />
        </div>
      </div>
      <div style={{ height: 8, display: "flex", background: "#f3f4f6" }}>
        <div style={{ width: `${share}%`, background: "#16a34a", transition: "width .3s" }} />
        <div style={{ flex: 1, background: total === 0 ? "#e5e7eb" : "#dc2626" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "8px 12px", fontSize: 13, background: "#f9fafb" }}>
        {!wallReady ? (
          <span style={{ color: "#6b7280" }}>{wallFailed ? t("wallLoadFailed") : t("loading")}</span>
        ) : total === 0 ? (
          <span style={{ color: "#6b7280" }}>{t("prosConsNoVotes")}</span>
        ) : (
          <>
            <span>{t("gradeLabel")} <b>{grade}</b> · {t("sortPositiveShare")}: {share}%</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><StanceIcon stance="positive" size={20} /> +{pos} · <StanceIcon stance="negative" size={20} /> −{neg} · {total} {t("votes")} · {t("scoreWord")} {score > 0 ? `+${score}` : score}</span>
          </>
        )}
      </div>
    </div>
  );

  // Taiwan election blackout banner (Li, 2026-12-09): replaces the
  // PROS/CONS bar (detail + Debate Plaza) for Taiwan leaders during the
  // blackout. The walls and composer below stay usable.
  const blackoutBannerEl = (
    <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden", background: "#fff", padding: "14px 16px", fontSize: 13, lineHeight: 1.6, color: "#4b5563" }}>
      {t("blackoutBanner")}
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
          <Link href={countryHref} style={{ color: "#2563eb", textDecoration: "none" }}>{countryName(leader, lang)}</Link>
          {" › "}
          <button type="button" onClick={() => setDebateOpen(false)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "#2563eb", fontSize: 13 }}>
            <LeaderName leader={leader} lang={lang} />
          </button>
          {" › "}
          <span style={{ color: "#111827", fontWeight: 600 }}>{t("debatePlaza")}</span>
        </nav>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <h1 style={{ fontFamily: "'Noto Serif SC', 'Songti SC', 'SimSun', serif", fontSize: 24, fontWeight: 900, margin: 0, color: "#10233f" }}>{t("debatePlaza")}</h1>
          <span style={{ fontSize: 13, color: "#6b7280" }}>{wallReady ? t("postsInTotal").replace("{n}", String(totalPosts)) : t("loading")}</span>
        </div>
        <div style={{ marginTop: 16 }}>{ratingHidden ? blackoutBannerEl : prosConsBar}</div>
        {deleteMsg && (
          <p style={{ fontSize: 14, color: "#15803d", background: "#dcfce7", borderRadius: 8, padding: "8px 12px", margin: "12px 0 0" }}>
            ✓ {deleteMsg}
          </p>
        )}
        <div style={{ position: "relative", marginTop: 20 }}>
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, background: "#dc2626", opacity: 0.4, transform: "translateX(-50%)" }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {wallBox(pros, "positive", plazaShown)}
            {wallBox(cons, "negative", plazaShown)}
          </div>
        </div>
        {(pros.length > plazaShown || cons.length > plazaShown) && (
          <button
            type="button"
            onClick={() => setPlazaShown((n) => n + WALL_PAGE)}
            style={{ display: "block", width: "100%", marginTop: 16, padding: "12px 16px", borderRadius: 12, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#111827" }}
          >
            {t("loadMore")} ({Math.min(pros.length, plazaShown) + Math.min(cons.length, plazaShown)} / {totalPosts})
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}
        <Link href={countryHref} style={{ color: "#2563eb", textDecoration: "none" }}>{countryName(leader, lang)}</Link>
        {" › "}
        <span style={{ color: "#111827", fontWeight: 600 }}><LeaderName leader={leader} lang={lang} /></span>
      </nav>
      {deleteMsg && (
        <p style={{ fontSize: 14, color: "#15803d", background: "#dcfce7", borderRadius: 8, padding: "8px 12px", margin: "0 0 12px" }}>
          ✓ {deleteMsg}
        </p>
      )}

      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* LEFT column: photo, identity, radar, tags */}
        <div style={{ flex: "0 1 300px", minWidth: 260, maxWidth: "100%" }}>
          <LeaderPhoto slug={leader.slug} name={leader.nameEn} nameZh={leader.nameZh} lang={lang} photoFile={displayPhotoFile} underlightUrl={dbPhoto?.underlightUrl ?? null} grade={grade} posShare={share} totalVotes={total} hideRating={ratingHidden} imgWidth={960} contributeTip={t("contributePortraitTip")} onContribute={() => router.push(`/upload-portrait?leader=${leader.slug}`)} />
          {/* Portrait lighting note (Li, 2026-12-10 16:54): short
              professional caption directly under the detail photo —
              the lighting changes with the rating. Only when a photo
              exists; the full disclaimer stays at the bottom of the
              page. */}
          {displayPhotoFile && (
            <p style={{ fontSize: 12, color: "#9ca3af", margin: "8px 0 0", lineHeight: 1.6 }}>
              {t("portraitLightingNote")}
            </p>
          )}
          {showDbPhoto && dbPhoto!.photoContributor && (
            <p style={{ fontSize: 13, color: "#6b7280", margin: "8px 0 0" }}>
              {(dbPhoto!.photoLicense === "AI-generated" ? t("aiPortraitBy") : t("portraitBy")).replace("{name}", dbPhoto!.photoContributor)}
            </p>
          )}
          <h1 className="ow-serif" style={{ margin: "12px 0 0", fontSize: 28, color: "#10233f", lineHeight: 1.2 }}>
            <LeaderName leader={leader} lang={lang} ruby />
          </h1>
          {/* Muse v74 title line: short office label + country, flag
              immediately right of the text (24×40). The flags stay on
              the same row as the title (Li, 2026-12-06) — but the title
              itself WRAPS: a long title (e.g. Yao Huaming's full Party
              post) used to be whiteSpace nowrap, so it pushed the flags
              past the narrow left column and they were clipped invisible
              (found 2026-12-07). The flags never shrink (flexShrink 0)
              and the row never wraps the flags away from the title. */}
          <p style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "nowrap", margin: "6px 0", color: "#374151", fontSize: 14 }}>
            <span>{titleTransText[titleTransKey] || titleName(displayLeader, lang)}</span>
            {/* Flags are filter buttons (Li, 2026-12-06): national flag ->
                that country's politicians; state/city flag -> that
                state/city's politicians. */}
            <Link href={countryHref} title={countryName(leader, lang)} style={{ display: "inline-flex", lineHeight: 0, flexShrink: 0 }}>
              <FlagImg code={leader.countryCode} width={40} height={24} ring alt={countryName(leader, lang)} />
            </Link>
            {subdiv?.kind === "state" ? (
              <Link href={`/?state=${subdiv.code}`} title={subdivName(subdiv.code)} style={{ display: "inline-flex", lineHeight: 0, flexShrink: 0 }}>
                <FlagImg code={subdiv.code} width={40} height={24} ring alt={subdiv.code} />
              </Link>
            ) : subdiv ? (
              // City and region flags both come from a direct URL (Wikimedia
              // Commons) — rendered the same way, with the subdivision name
              // as the filter tooltip.
              <Link href={`/?state=${subdiv.code}`} title={subdiv.name} style={{ display: "inline-flex", lineHeight: 0, flexShrink: 0 }}>
                <DirectFlagImg src={subdiv.src} alt={subdiv.name} />
              </Link>
            ) : null}
            {/* Title auto-translates on display (Li, 2026-12-08); no
                button — it was removed once auto-translation landed.
                Chinese/English UI already show the title in their own
                language. */}
          </p>
          {titleTransError && (
            <p style={{ fontSize: 12, color: "#b91c1c", margin: "0 0 6px" }}>{titleTransError}</p>
          )}
          <a
            href={xHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", textDecoration: "none", fontSize: 14, fontWeight: 600 }}
          >
            Share to <span style={{ fontSize: 17, fontWeight: 800 }}>X</span>
          </a>
          {/* Owner-only undo for a bad (auto-)approval (Li, 2026-12-07):
              remove this leader from the directory. Posts and votes
              cascade with the leader row (migration 0012). */}
          {user?.isOwner && (
            <div style={{ marginTop: 10 }}>
              <button
                onClick={async () => {
                  if (!window.confirm(t("adminRemoveConfirm"))) return;
                  const res = await removeLeader(leader.slug);
                  if (!res.ok) {
                    alert(res.error);
                    return;
                  }
                  if (res.data?.error) {
                    alert(res.data.error);
                    return;
                  }
                  // Delete-result rule (Li, 2026-12-07): removing a leader
                  // must say so explicitly, not just navigate home.
                  alert(t("adminRemoveDone"));
                  router.push("/");
                }}
                style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #fecaca", background: "#fff", color: "#b91c1c", cursor: "pointer", fontSize: 13 }}
              >
                {t("adminRemoveLeader")}
              </button>
            </div>
          )}
          <p style={{ fontSize: 13, margin: "6px 0 0" }}>
            <a href={wikiUrl} target="_blank" rel="noopener noreferrer">Wikipedia</a>
            {commonsUrl && (
              <> · <a href={commonsUrl} target="_blank" rel="noopener noreferrer">Public domain</a></>
            )}
          </p>

          {/* Upload button (Li, 2026-12-07): hidden once the leader has
              a portrait — the +📷 badge on the photo already hides itself;
              this button now follows the same rule. */}
          {!displayPhotoFile && (
            <Link
              href={`/upload-portrait?leader=${leader.slug}`}
              style={{ display: "inline-block", marginTop: 12, padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", textDecoration: "none", fontSize: 14, fontWeight: 600 }}
            >
              {t("uploadSuggestButton")}
            </Link>
          )}


          {!ratingHidden && (
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 12, marginTop: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                <b style={{ color: "#10233f", fontSize: 14, whiteSpace: "nowrap" }}>{t("radarTitle")}</b>
                <span style={{ fontSize: 11, color: "#6b7280", whiteSpace: "nowrap" }}>{t("radarNeutral")}</span>
              </div>
              <RadarChart positive={pos} negative={neg} dimVotes={dimVotes} />
            </div>
          )}

          <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 12, marginTop: 16 }}>
            <Tags leaderSlug={leader.slug} />
          </div>
        </div>

        {/* RIGHT column: PROS/CONS bar, walls, View All, composer */}
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          {ratingHidden ? blackoutBannerEl : prosConsBar}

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
              onClick={() => { setPlazaShown(WALL_PAGE); setDebateOpen(true); }}
              style={{ display: "block", width: "100%", padding: "12px 24px", borderRadius: 999, border: "none", background: "#111827", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}
            >
              {wallReady ? t("viewAllPosts").replace("{n}", String(totalPosts)) : t("loading")}
            </button>
          </div>

          <div ref={composerRef}>
            <PostComposer leader={leader} rebutting={rebutting} onClearRebutting={() => setRebutting(null)} />
          </div>
        </div>
      </div>

      {/* Portrait disclaimer (Li feedback, 2026-12-09): moved down here
          from under the photo — it took ~5 lines of first-screen space
          before any opinion was visible. Same text, now a small muted
          full-width line at the very bottom of the page. */}
      <p style={{ fontSize: 12, color: "#9ca3af", margin: "16px 0 0", lineHeight: 1.6 }}>
        {t("portraitDisclaimer")}
      </p>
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
