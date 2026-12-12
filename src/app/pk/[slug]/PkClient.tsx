// Opinion Wall — weekly PK detail page (client).
// One PK per week: two leaders head-to-head. Users vote for ONE side
// (one vote per device per event) and comment on the matchup.
// Event metadata comes from src/data/pk-events.ts (static); votes +
// comments come from Supabase (pk_votes / pk_comments, migration
// 0024). When the migration has not been run yet the page still
// renders the matchup + leader ratings and says voting is being set
// up — it never invents vote counts.
//
// Leaders resolve from the merged roster (useApp().allLeaders), so a
// leader added from the site (e.g. Gadi Eisenkot, added by the owner)
// appears without a rebuild. A side whose leader is not listed yet
// shows a "Not listed yet" card and its vote button is disabled.
//
// Taiwan election blackout (Li, 2026-12-09): during the blackout a PK
// involving a Republic of China (Taiwan) leader hides the vote counts
// and disables voting, same as the homepage ranking. PK events should
// not pair Taiwan leaders during the blackout window.

"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PkEvent } from "@/data/pk-events";
import { pkDateRange, pkStatus } from "@/data/pk-events";
import type { Dict, LangCode } from "@/lib/i18n";
import { gradeFromVotes, shareFromVotes, scoreFromVotes, type Leader } from "@/data/leaders";
import { useApp, countryName } from "@/lib/store";
import { getDeviceHash } from "@/lib/device";
import { fallbackDisplayName } from "@/lib/names";
import { taiwanBlackoutNow, isTaiwanLeader } from "@/lib/blackout";
import { LeaderPhoto, FlagImg, GRADE_COLOR } from "@/components/Avatar";
import LeaderName from "@/components/LeaderName";
import StanceIcon from "@/components/StanceIcon";
import {
  loadPkComments,
  loadPkState,
  pkShares,
  removePkComment,
  submitPkComment,
  submitPkVote,
  type PkCommentRow,
  type PkCounts,
  type PkState,
} from "@/lib/pk";

const SIDE_A_COLOR = "#2563eb";
const SIDE_B_COLOR = "#dc2626";

function StatusBadge({ status, t }: { status: string; t: (k: keyof Dict) => string }) {
  const bg = status === "live" ? "#16a34a" : status === "upcoming" ? "#d97706" : "#6b7280";
  const label = status === "live" ? t("pkLive") : status === "upcoming" ? t("pkUpcoming") : t("pkEnded");
  return (
    <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, background: bg, color: "#fff", fontSize: 12, fontWeight: 700 }}>
      {label}
    </span>
  );
}

function LeaderSideCard({
  leader, slug, side, color, votes, share, myVote, voteDisabled, voteNote, onVote, voting,
  t, lang, leaderPhotos, boardCounts, blackout,
}: {
  leader: Leader | undefined;
  slug: string;
  side: "A" | "B";
  color: string;
  votes: number;
  share: number;
  myVote: boolean;
  voteDisabled: boolean;
  voteNote: string | null;
  onVote: () => void;
  voting: boolean;
  t: (k: keyof Dict) => string;
  lang: LangCode;
  leaderPhotos: Record<string, { photoUrl: string | null; underlightUrl: string | null }>;
  boardCounts: Record<string, { pos: number; neg: number }>;
  blackout: boolean;
}) {
  const db = leaderPhotos[slug];
  const photoFile = leader ? (db && db.photoUrl ? db.photoUrl : leader.photoFile) : undefined;
  const counts = leader ? (boardCounts[leader.slug] ?? { pos: 0, neg: 0 }) : { pos: 0, neg: 0 };
  const grade = gradeFromVotes(counts.pos, counts.neg);
  const posShare = shareFromVotes(counts.pos, counts.neg);
  const totalVotes = counts.pos + counts.neg;
  const score = scoreFromVotes(counts.pos, counts.neg);
  const ratingHidden = blackout && leader ? isTaiwanLeader(leader.countryCode) : false;
  // PROS/CONS bar (same as the leader detail page) — placed at the TOP of
  // each PK side, above the photo (Li, 2026-12-10 22:01).
  const prosConsBar = leader && !ratingHidden ? (
    <div style={{ borderBottom: "1px solid #e5e7eb", background: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", padding: "12px 14px", gap: 10 }}>
        <div style={{ flex: 1, textAlign: "left", fontWeight: 700, color: "#15803d", fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>
          <StanceIcon stance="positive" size={24} /> {t("pros")} · {totalVotes === 0 ? "—%" : `${posShare}%`}
        </div>
        <div style={{ textAlign: "center", flexShrink: 0 }}>
          <div style={{ width: 48, height: 48, borderRadius: "50%", background: GRADE_COLOR[grade] || "#111827", color: grade === "A+" ? "#111827" : "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: grade === "S" ? 26 : 22, fontWeight: 800, margin: "0 auto" }}>
            {grade}
          </div>
          <div style={{ fontSize: 11, color: "#6b7280", marginTop: 3 }}>{t("overall")}</div>
        </div>
        <div style={{ flex: 1, textAlign: "right", fontWeight: 700, color: "#dc2626", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
          {totalVotes === 0 ? "—%" : `${100 - posShare}%`} · {t("cons")} <StanceIcon stance="negative" size={24} />
        </div>
      </div>
      <div style={{ height: 8, display: "flex", background: "#f3f4f6" }}>
        <div style={{ width: `${posShare}%`, background: "#16a34a", transition: "width .3s" }} />
        <div style={{ flex: 1, background: totalVotes === 0 ? "#e5e7eb" : "#dc2626" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "7px 12px", fontSize: 12, background: "#f9fafb" }}>
        {totalVotes === 0 ? (
          <span style={{ color: "#6b7280" }}>{t("prosConsNoVotes")}</span>
        ) : (
          <>
            <span>{t("gradeLabel")} <b>{grade}</b> · {t("sortPositiveShare")}: {posShare}%</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><StanceIcon stance="positive" size={18} /> +{counts.pos} · <StanceIcon stance="negative" size={18} /> −{counts.neg} · {totalVotes} {t("votes")} · {t("scoreWord")} {score > 0 ? `+${score}` : score}</span>
          </>
        )}
      </div>
    </div>
  ) : null;
  return (
    <div style={{ background: "#fff", border: `2px solid ${myVote ? color : "#e5e7eb"}`, borderRadius: 16, overflow: "hidden", display: "flex", flexDirection: "column" }}>
      {leader ? (
        <>
          {prosConsBar}
          <LeaderPhoto
            slug={leader.slug}
            name={leader.nameEn}
            nameZh={leader.nameZh}
            lang={lang}
            photoFile={photoFile}
            underlightUrl={db?.underlightUrl ?? null}
            grade={grade}
            posShare={posShare}
            totalVotes={totalVotes}
            hideRating={ratingHidden}
          />
          <div style={{ padding: "12px 14px 16px", display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
            <div className="ow-serif" style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.3 }}>
              <LeaderName leader={leader} lang={lang} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#6b7280" }}>
              <FlagImg code={leader.countryCode} width={20} height={15} alt={countryName(leader, lang)} />
              <span>{leader.roleEn}</span>
            </div>
            <div style={{ fontSize: 13, color: "#374151" }}>
              {ratingHidden ? t("blackoutNote") : `${votes} ${t("pkVotes")} · ${share}%`}
            </div>
            <button
              onClick={onVote}
              disabled={voteDisabled || voting}
              aria-pressed={myVote}
              style={{
                marginTop: 8, padding: "12px 10px", borderRadius: 10, border: "none",
                background: myVote ? color : voteDisabled ? "#9ca3af" : color,
                color: "#fff", fontSize: 15, fontWeight: 700,
                cursor: voteDisabled || voting ? "not-allowed" : "pointer",
              }}
            >
              {myVote ? t("pkYouVotedFor").replace("{name}", leader.nameEn) : t("pkVoteFor").replace("{name}", leader.nameEn)}
            </button>
            {voteNote && <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>{voteNote}</div>}
            <Link href={`/leader/${leader.slug}/`} style={{ fontSize: 13, color: "#2563eb", textDecoration: "none", marginTop: 4 }}>
              {t("pkViewLeader").replace("{name}", leader.nameEn)} →
            </Link>
          </div>
        </>
      ) : (
        <div style={{ padding: "24px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, flex: 1, justifyContent: "center", minHeight: 240 }}>
          <div
            style={{
              width: 72, height: 72, borderRadius: "50%", background: "#e5e7eb",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 28, fontWeight: 800, color: "#6b7280",
            }}
          >
            ?
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#374151" }}>{t("pkLeaderNotListed")}</div>
          <div style={{ fontSize: 12, color: "#6b7280", textAlign: "center" }}>
            Side {side} — {slug}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PkClient({ event }: { event: PkEvent }) {
  const { t, lang, user, charLimit, allLeaders, leaderPhotos, loadLeaderPhotos, boardCounts, loadBoardCounts } = useApp();
  const status = pkStatus(event);
  const blackout = taiwanBlackoutNow();
  const leaderA = useMemo(() => allLeaders.find((l) => l.slug === event.leaderA), [allLeaders, event.leaderA]);
  const leaderB = useMemo(() => allLeaders.find((l) => l.slug === event.leaderB), [allLeaders, event.leaderB]);
  const blackoutPair = blackout && ((leaderA && isTaiwanLeader(leaderA.countryCode)) || (leaderB && isTaiwanLeader(leaderB.countryCode)));

  const [pkState, setPkState] = useState<PkState>({ counts: { a: 0, b: 0, total: 0 }, myVote: null, tablesReady: false });
  const [pkLoaded, setPkLoaded] = useState(false);
  const [voting, setVoting] = useState<string | null>(null);
  const [voteMsg, setVoteMsg] = useState<string | null>(null);
  const [comments, setComments] = useState<PkCommentRow[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [commentSide, setCommentSide] = useState<string | "">("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentMsg, setCommentMsg] = useState<string | null>(null);
  const [expandedCollapsed, setExpandedCollapsed] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refreshPk = useCallback(async () => {
    const s = await loadPkState(event.slug, event.leaderA, event.leaderB, user?.id ?? null);
    setPkState(s);
    setPkLoaded(true);
  }, [event.slug, event.leaderA, event.leaderB, user?.id]);

  const refreshComments = useCallback(async () => {
    setComments(await loadPkComments(event.slug));
    setCommentsLoaded(true);
  }, [event.slug]);

  useEffect(() => { void loadBoardCounts(); }, [loadBoardCounts]);
  useEffect(() => { void loadLeaderPhotos([event.leaderA, event.leaderB]); }, [loadLeaderPhotos, event.leaderA, event.leaderB]);
  useEffect(() => { void refreshPk(); }, [refreshPk]);
  useEffect(() => { void refreshComments(); }, [refreshComments]);

  const counts: PkCounts = pkState.counts;
  const shares = pkShares(counts);
  const votingOpen = status === "live" && !blackoutPair;
  const voteDisabled = !votingOpen || !pkLoaded || !pkState.tablesReady || pkState.myVote !== null;

  // Douyin-style countdown to the end of the PK (endAt day, UTC). Ticks
  // every second while live.
  const endMs = useMemo(() => new Date(`${event.endAt}T23:59:59Z`).getTime(), [event.endAt]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (status !== "live") return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status]);
  const countdown = useMemo(() => {
    const ms = endMs - nowMs;
    if (ms <= 0) return t("pkEnded");
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${sec}s`;
    return `${m}m ${sec}s`;
  }, [endMs, nowMs, t]);

  const doVote = async (leaderSlug: string) => {
    if (voteDisabled || voting) return;
    setVoting(leaderSlug);
    setVoteMsg(null);
    const res = await submitPkVote(event.slug, leaderSlug);
    setVoting(null);
    if (!res.ok) {
      setVoteMsg(res.error);
      return;
    }
    setVoteMsg(t("pkVoteRecorded"));
    await refreshPk();
  };

  const doPostComment = async () => {
    if (postingComment) return;
    setPostingComment(true);
    setCommentMsg(null);
    const res = await submitPkComment({
      eventSlug: event.slug,
      side: commentSide || null,
      text: commentText,
      charLimit: charLimit(),
      lang,
      isLoggedIn: !!user,
    });
    setPostingComment(false);
    if (!res.ok) {
      setCommentMsg(res.error);
      return;
    }
    setCommentText("");
    setCommentSide("");
    setCommentMsg(t("pkCommentPosted"));
    await refreshComments();
  };

  const doDeleteComment = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    const res = await removePkComment(id);
    setDeletingId(null);
    if (!res.ok) {
      setCommentMsg(res.error || "Could not delete the comment.");
      return;
    }
    setCommentMsg(t("pkCommentDeleted"));
    await refreshComments();
  };

  const collapseLabelText = (label: string | null): string => {
    if (label === "unsubstantiated") return t("collapseUnsubstantiated");
    if (label === "vulgar") return t("collapseVulgar");
    if (label === "personal_attack") return t("collapsePersonalAttack");
    if (label === "graphic") return t("collapseGraphic");
    return t("collapseUnsubstantiated");
  };

  const sideName = (slug: string | null): string => {
    if (slug === event.leaderA) return leaderA?.nameEn ?? slug;
    if (slug === event.leaderB) return leaderB?.nameEn ?? slug;
    return "";
  };

  const voteNoteFor = (slug: string): string | null => {
    if (!pkLoaded) return t("loading");
    if (!pkState.tablesReady) return t("pkVotingSoon");
    if (status === "upcoming") return t("pkVoteNotOpen").replace("{date}", event.startAt);
    if (status === "ended") return t("pkVoteClosed");
    if (blackoutPair) return t("blackoutNote");
    if (pkState.myVote && pkState.myVote !== slug) return t("pkAlreadyVoted");
    return null;
  };

  const limit = charLimit();
  const overLimit = commentText.length > limit;

  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "16px 16px 24px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>
        <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
        {" > "}
        <Link href="/events" style={{ color: "#6b7280", textDecoration: "none" }}>{t("events")}</Link>
        {" > "}
        {lang === "zh-CN" || lang === "zh-TW" ? event.titleZh : event.titleEn}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
        <h1 className="ow-serif" style={{ fontSize: 28, fontWeight: 800, color: "#10233f", margin: 0, lineHeight: 1.2 }}>
          {lang === "zh-CN" || lang === "zh-TW" ? event.titleZh : event.titleEn}
        </h1>
        <StatusBadge status={status} t={t} />
      </div>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>{pkDateRange(event)}</div>

      {/* Douyin-style PK bar (血条) — at the TOP, big blue-vs-red split with live scores and a countdown (Li, 2026-12-10 22:06). */}
      <div style={{ marginBottom: 16 }}>
        {blackoutPair ? (
          <div style={{ fontSize: 13, color: "#6b7280", fontWeight: 600 }}>{t("blackoutNote")}</div>
        ) : !pkLoaded ? (
          <div style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>{t("loading")}</div>
        ) : !pkState.tablesReady ? (
          <div style={{ fontSize: 13, color: "#6b7280", fontWeight: 600 }}>{t("pkVotingSoon")}</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 14, fontWeight: 800, flexWrap: "wrap" }}>
              <span style={{ color: SIDE_A_COLOR }}>{leaderA?.nameEn ?? event.leaderA} · {counts.a} {t("pkVotes")} ({shares.a}%)</span>
              <span style={{ margin: "0 auto", background: "#111827", color: "#fff", borderRadius: 999, padding: "4px 12px", fontSize: 13, fontWeight: 800, whiteSpace: "nowrap" }}>
                ⏱ {status === "live" ? countdown : status === "upcoming" ? t("pkUpcoming") : t("pkEnded")}
              </span>
              <span style={{ color: SIDE_B_COLOR }}>({shares.b}%) {counts.b} {t("pkVotes")} · {leaderB?.nameEn ?? event.leaderB}</span>
            </div>
            <div style={{ display: "flex", height: 36, borderRadius: 999, overflow: "hidden", background: "#e5e7eb" }}>
              <div style={{ width: `${shares.a}%`, background: SIDE_A_COLOR, transition: "width .3s" }} />
              <div style={{ width: `${shares.b}%`, background: SIDE_B_COLOR, transition: "width .3s" }} />
            </div>
            <div style={{ textAlign: "center", fontSize: 12, color: "#6b7280", marginTop: 4, fontWeight: 600 }}>
              {t("pkTotalVotes").replace("{n}", String(counts.total))}
            </div>
          </>
        )}
      </div>

      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "14px 16px", marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 4 }}>{t("pkNewsContext")}</div>
        <div style={{ fontSize: 14, lineHeight: 1.6, color: "#111827" }}>
          {lang === "zh-CN" || lang === "zh-TW" ? event.newsZh : event.newsEn}
        </div>
      </div>

      {/* VS panel — kept at the pre-widening width (1000) so leader photos stay their previous size; only the page container is 1600 (Li, 2026-12-10 21:56). */}
      <div style={{ maxWidth: 1000, margin: "0 auto 12px", display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 12, alignItems: "stretch" }}>
        <LeaderSideCard
          leader={leaderA} slug={event.leaderA} side="A" color={SIDE_A_COLOR}
          votes={counts.a} share={shares.a} myVote={pkState.myVote === event.leaderA}
          voteDisabled={voteDisabled || !leaderA} voteNote={voteNoteFor(event.leaderA)}
          onVote={() => void doVote(event.leaderA)} voting={voting === event.leaderA}
          t={t} lang={lang} leaderPhotos={leaderPhotos} boardCounts={boardCounts} blackout={blackout}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 52, height: 52, borderRadius: "50%", background: "#111827",
              color: "#fff", fontWeight: 900, fontSize: 16,
            }}
          >
            {t("pkVs")}
          </span>
        </div>
        <LeaderSideCard
          leader={leaderB} slug={event.leaderB} side="B" color={SIDE_B_COLOR}
          votes={counts.b} share={shares.b} myVote={pkState.myVote === event.leaderB}
          voteDisabled={voteDisabled || !leaderB} voteNote={voteNoteFor(event.leaderB)}
          onVote={() => void doVote(event.leaderB)} voting={voting === event.leaderB}
          t={t} lang={lang} leaderPhotos={leaderPhotos} boardCounts={boardCounts} blackout={blackout}
        />
      </div>

      {voteMsg && <div style={{ fontSize: 13, color: "#16a34a", fontWeight: 600, marginBottom: 12 }}>{voteMsg}</div>}

      {/* Comments on the matchup */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "16px", marginTop: 16 }}>
        <h2 className="ow-serif" style={{ fontSize: 20, fontWeight: 800, color: "#10233f", margin: "0 0 12px" }}>
          {t("pkComments")}
        </h2>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          {([["", t("pkNoSide")], [event.leaderA, leaderA ? t("pkBacks").replace("{name}", leaderA.nameEn) : event.leaderA], [event.leaderB, leaderB ? t("pkBacks").replace("{name}", leaderB.nameEn) : event.leaderB]] as const).map(([value, label]) => (
            <button
              key={value || "none"}
              onClick={() => setCommentSide(value)}
              aria-pressed={commentSide === value}
              style={{
                padding: "6px 14px", borderRadius: 999, cursor: "pointer", fontSize: 13, fontWeight: commentSide === value ? 700 : 400,
                border: "none", background: commentSide === value ? "#111827" : "#f3f4f6",
                color: commentSide === value ? "#fff" : "#111827",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <textarea
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          placeholder={t("pkCommentPlaceholder")}
          rows={3}
          style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 10, border: "1px solid #d1d5db", fontSize: 14, resize: "vertical", background: "#fff" }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          <span style={{ fontSize: 12, color: overLimit ? "#dc2626" : "#6b7280" }}>
            {commentText.length} / {limit}
          </span>
          <button
            onClick={() => void doPostComment()}
            disabled={postingComment || commentText.trim().length < 10 || overLimit}
            style={{
              padding: "10px 20px", borderRadius: 10, border: "none",
              background: postingComment || commentText.trim().length < 10 || overLimit ? "#9ca3af" : "#111827",
              color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer",
            }}
          >
            {postingComment ? t("posting") : t("pkPostComment")}
          </button>
        </div>
        {commentMsg && <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{commentMsg}</div>}

        <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          {!commentsLoaded ? (
            <div style={{ fontSize: 13, color: "#9ca3af" }}>{t("loading")}</div>
          ) : comments.length === 0 ? (
            <div style={{ fontSize: 13, color: "#6b7280" }}>{t("pkNoCommentsYet")}</div>
          ) : (
            comments.map((c) => {
              const isMine =
                (user && c.account_id === user.id) ||
                (!user && c.device_hash === getDeviceHash());
              const expanded = !!expandedCollapsed[c.id];
              return (
                <div key={c.id} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: "#6b7280", marginBottom: 4 }}>
                    <span style={{ fontWeight: 700, color: "#374151" }}>{c.account_id ? fallbackDisplayName(c.account_id, "en") : fallbackDisplayName(c.id, lang)}</span>
                    {c.leader_slug && (
                      <span style={{ padding: "2px 8px", borderRadius: 999, background: "#eef2f7", color: "#10233f", fontWeight: 600 }}>
                        {t("pkBacks").replace("{name}", sideName(c.leader_slug))}
                      </span>
                    )}
                    <span>{new Date(c.created_at).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" })}</span>
                    {isMine && (
                      <button
                        onClick={() => void doDeleteComment(c.id)}
                        disabled={deletingId === c.id}
                        style={{ marginLeft: "auto", background: "none", border: "none", cursor: "pointer", color: "#dc2626", fontSize: 12, padding: 0 }}
                      >
                        {t("deletePost")}
                      </button>
                    )}
                  </div>
                  {c.collapsed && !expanded ? (
                    <div>
                      <div style={{ fontSize: 12, color: "#92400e", background: "#fef3c7", borderRadius: 6, padding: "4px 8px", display: "inline-block" }}>
                        {collapseLabelText(c.collapse_label)}
                      </div>
                      <button
                        onClick={() => setExpandedCollapsed((m) => ({ ...m, [c.id]: true }))}
                        style={{ display: "block", marginTop: 6, background: "none", border: "none", cursor: "pointer", color: "#2563eb", fontSize: 13, padding: 0 }}
                      >
                        {t("collapseShow")}
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 14, lineHeight: 1.6, color: "#111827", whiteSpace: "pre-wrap" }}>{c.text}</div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
