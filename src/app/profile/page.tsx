// Opinion Wall — Profile page.
// Click the header username/avatar to enter. Shows the three status
// blocks (level · XP / Ad-free · logged in / Paid membership
// coming soon), points balance, level, posts, nominations, certification
// progress (n/5), the points history (time, reason, points earned or
// spent), the Pro redemption (100 points = 30 days Pro, with the Pro
// expiry date once redeemed), and the My posts list. All data comes
// from Supabase Auth + the accounts / contribution_events / reasons
// tables. Logged-out visitors see a login prompt only; nobody sees
// anyone else's profile.

"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp, leaderName } from "@/lib/store";
import { getLeader } from "@/data/leaders";
import { UserAvatar } from "@/components/Avatar";
import LevelBadge from "@/components/LevelBadge";
import StanceIcon from "@/components/StanceIcon";
import PostEditForm from "@/components/PostEditForm";

export default function ProfilePage() {
  const { t, user, myPosts, lang, pointsEvents, redeemProPoints, authReady, backendConfigured, editPost, deletePost } = useApp();
  const [redeemMsg, setRedeemMsg] = useState("");
  const [redeemOk, setRedeemOk] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  // Points-history kind labels live in i18n (they render in the UI).
  const kindLabel = (kind: string) =>
    kind === "nomination" ? t("pointsEventNomination")
      : kind === "portrait" ? t("pointsEventPortrait")
      : kind === "liked-reason" ? t("pointsEventLiked")
      : kind === "redeem-pro" ? t("pointsEventRedeemPro")
      : kind;
  // Collapse + label (Li, 2026-12-06): which of my collapsed posts I
  // have opened with the Show button (per-post, session-only).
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

  const doSaveEdit = async (postId: string, stance: "positive" | "negative", text: string, sourceUrl: string, sourceType: string) => {
    setEditBusy(true);
    setEditError("");
    const res = await editPost(postId, stance, text, sourceUrl, sourceType);
    setEditBusy(false);
    if (!res.ok) { setEditError(res.error || t("editSaveFailed")); return; }
    setEditingId(null);
  };

  const doDeletePost = async (postId: string) => {
    setDeleteBusy(true);
    setDeleteError("");
    setDeleteMsg("");
    const res = await deletePost(postId);
    setDeleteBusy(false);
    if (!res.ok) { setDeleteError(res.error || t("deleteFailed")); return; }
    setConfirmDeleteId(null);
    setDeleteMsg(t("deletePostDone"));
  };
  const collapseLabelText = (label?: string | null) =>
    label === "vulgar" ? t("collapseVulgar")
      : label === "personal_attack" ? t("collapsePersonalAttack")
      : label === "graphic" ? t("collapseGraphic")
      : t("collapseUnsubstantiated");

  // Edit/delete your own posts (Li, 2026-12-06): every post in My posts
  // is mine, so the Edit/Delete buttons, the inline editor and the
  // delete confirmation render for each item (collapsed or not).
  const ownActions = (p: (typeof myPosts)[number]) => (
    <>
      <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => { setConfirmDeleteId(null); setEditError(""); setEditingId(editingId === p.id ? null : p.id); }}
          style={{ padding: "5px 12px", borderRadius: 999, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          ✏️ {t("editPost")}
        </button>
        <button
          type="button"
          onClick={() => { setEditingId(null); setDeleteError(""); setConfirmDeleteId(confirmDeleteId === p.id ? null : p.id); }}
          style={{ padding: "5px 12px", borderRadius: 999, border: "1px solid #fca5a5", background: "#fff", color: "#dc2626", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          🗑️ {t("deletePost")}
        </button>
      </div>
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
    </>
  );

  if (!authReady) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px", textAlign: "center" }}>
        <p style={{ color: "#6b7280" }}>{t("loading")}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px", textAlign: "center" }}>
        <h1 style={{ color: "#10233f" }}>{t("myProfile")}</h1>
        <p style={{ color: "#6b7280" }}>{t("logInToViewProfile")}</p>
        <Link href="/login" style={{ display: "inline-block", padding: "10px 20px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 600 }}>
          {t("login")}
        </Link>
        {!backendConfigured && (
          <p style={{ color: "#6b7280", fontSize: 13, marginTop: 16 }}>
            {t("backendLoginUnavailable")}
          </p>
        )}
      </div>
    );
  }

  // 6-tier ranks (Li, 2026-12-09; same thresholds as /points): Diamond 2000+,
  // Platinum 1000+, Gold Star 500+, Silver Star 200+, Bronze Star 50+, else Novice.
  const level = user.points >= 2000 ? t("rankDiamond") : user.points >= 1000 ? t("rankPlatinum") : user.points >= 500 ? t("levelGold") : user.points >= 200 ? t("levelExperienced") : user.points >= 50 ? t("noviceReviewer") : t("rankNovice");
  const xp = user.points;
  const certProgress = Math.min(5, user.nominations);
  const proActive = user.proUntil ? new Date(user.proUntil).getTime() > Date.now() : false;
  const pointsToGo = Math.max(0, 100 - user.points);

  const redeem = async () => {
    setRedeemMsg("");
    setRedeemOk(false);
    setRedeeming(true);
    const res = await redeemProPoints();
    setRedeeming(false);
    if (!res.ok) { setRedeemMsg(res.error || t("redeemFailed")); return; }
    setRedeemOk(true);
    setRedeemMsg(t("redeemProDone").replace("{date}", res.proUntil ? new Date(res.proUntil).toLocaleDateString() : ""));
  };

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}
        <span style={{ color: "#111827", fontWeight: 600 }}>{t("myProfile")}</span>
      </nav>

      <div style={{ display: "flex", gap: 16, alignItems: "center", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20 }}>
        <UserAvatar name={user.name} size={72} />
        <div>
          <h1 style={{ margin: 0, fontSize: 26, color: "#10233f" }}>{user.name}</h1>
          <p style={{ margin: "4px 0", color: "#6b7280", fontSize: 14 }}>{user.email} · {t("memberLabel")}</p>
          <p style={{ margin: "4px 0", color: "#6b7280", fontSize: 13 }}>{t("memberSince").replace("{date}", new Date(user.createdAt).toLocaleDateString())}</p>
          {user.supporterTier && <p style={{ margin: "4px 0", fontSize: 13, fontWeight: 700 }}>★ {user.supporterTier === "pro" ? "Pro" : "Supporter"}</p>}
          {proActive && user.proUntil && (
            <p style={{ margin: "4px 0", fontSize: 13, fontWeight: 700, color: "#15803d" }}>
              {t("proUntil")}: {new Date(user.proUntil).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>

      {/* Account status — the three blocks */}
      <h2 style={{ margin: "24px 0 12px", color: "#10233f" }}>{t("accountStatus")}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <div style={{ background: "#ea580c", color: "#fff", borderRadius: 12, padding: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 10 }}>
          <LevelBadge points={user.points} size={32} />
          <span>
            {level} · {xp} XP
          </span>
        </div>
        <div style={{ background: "#16a34a", color: "#fff", borderRadius: 12, padding: 16, fontWeight: 700 }}>
          {t("adFreeLoggedIn")}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginTop: 16 }}>
        <Stat label={t("points")} value={String(user.points)} />
        <Stat label={t("level")} value={level} />
        <Stat label={t("postsCount")} value={String(myPosts.length)} />
        <Stat label={t("nominations")} value={String(user.nominations)} />
      </div>

      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginTop: 16 }}>
        <b>{t("certification")}:</b>{" "}
        {user.certified ? t("certifiedContributor") + " ★" : `${t("notCertified")} · ${certProgress}/5`}
        <div style={{ height: 8, background: "#e5e7eb", borderRadius: 999, marginTop: 8 }}>
          <div style={{ width: `${(certProgress / 5) * 100}%`, height: "100%", background: "#16a34a", borderRadius: 999 }} />
        </div>
        <p style={{ fontSize: 13, color: "#6b7280", margin: "8px 0 0" }}>
          {t("certifyNote")}
        </p>
      </div>

      {/* Redeem Pro with points */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginTop: 16 }}>
        <b>{t("redeemPro")}</b>
        <p style={{ fontSize: 13, color: "#6b7280", margin: "6px 0 12px" }}>
          {t("redeemProInfo")}
        </p>
        <button
          onClick={() => void redeem()}
          disabled={redeeming || user.points < 100}
          style={{
            padding: "10px 20px", borderRadius: 8, border: "none",
            background: user.points >= 100 ? "#16a34a" : "#9ca3af",
            color: "#fff", fontWeight: 700, cursor: user.points >= 100 ? "pointer" : "not-allowed",
          }}
        >
          {redeeming ? t("redeeming") : user.points >= 100 ? t("redeemPro") : `${pointsToGo} ${t("pointsNeeded")} (100)`}
        </button>
        {redeemMsg && <p style={{ fontSize: 13, margin: "8px 0 0", color: redeemOk ? "#15803d" : "#dc2626" }}>{redeemMsg}</p>}
      </div>

      {/* Points history */}
      <h2 style={{ margin: "24px 0 12px", color: "#10233f" }}>{t("pointsHistory")}</h2>
      {pointsEvents.length === 0 ? (
        <p style={{ color: "#9ca3af" }}>{t("noPointsEventsYet")}</p>
      ) : (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden" }}>
          {pointsEvents.map((e) => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderBottom: "1px solid #f3f4f6", fontSize: 14 }}>
              <span>{kindLabel(e.kind)}</span>
              <span style={{ color: "#6b7280", fontSize: 13 }}>{new Date(e.createdAt).toLocaleString()}</span>
              <b style={{ color: e.points >= 0 ? "#15803d" : "#dc2626", minWidth: 52, textAlign: "right" }}>
                {e.points >= 0 ? `+${e.points}` : e.points}
              </b>
            </div>
          ))}
        </div>
      )}

      <h2 style={{ margin: "24px 0 12px", color: "#10233f" }}>{t("myPosts")} ({myPosts.length})</h2>
      {deleteMsg && (
        <p style={{ fontSize: 14, color: "#15803d", background: "#dcfce7", borderRadius: 8, padding: "8px 12px", margin: "0 0 12px" }}>
          ✓ {deleteMsg}
        </p>
      )}
      {myPosts.length === 0 ? (
        <p style={{ color: "#9ca3af" }}>{t("noPostsYet")}</p>
      ) : (
        myPosts.map((p) => {
          const leader = getLeader(p.leaderSlug);
          // Collapse + label (Li, 2026-12-06): a collapsed post shows
          // only the warning bar + Show button here too — the text
          // stays hidden until I open it with one click.
          if (p.collapsed && !expandedCollapsed[p.id]) {
            return (
              <div key={p.id} style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 10 }}>
                <div style={{ fontSize: 13, color: "#6b7280" }}>
                  {leader ? leaderName(leader, lang) : p.leaderSlug} · {p.stance === "positive" ? t("positivePost") : t("negativePost")} · <StanceIcon stance="positive" size={20} /> {p.likes} · {new Date(p.createdAt).toLocaleString()}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                  <span style={{ fontSize: 16, lineHeight: 1 }}>⚠️</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{t("collapseHidden")}</span>
                  <span style={{ fontSize: 12, color: "#6b7280" }}>· {collapseLabelText(p.collapseLabel)}</span>
                  <button
                    type="button"
                    onClick={() => setExpandedCollapsed((m) => ({ ...m, [p.id]: true }))}
                    style={{ marginLeft: "auto", padding: "6px 14px", borderRadius: 999, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                  >
                    {t("collapseShow")}
                  </button>
                </div>
                {ownActions(p)}
              </div>
            );
          }
          return (
            <div key={p.id} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 10 }}>
              <Link href={`/leader/${p.leaderSlug}/`} style={{ display: "block", textDecoration: "none", color: "inherit" }}>
                <div style={{ fontSize: 13, color: "#6b7280" }}>
                  {leader ? leaderName(leader, lang) : p.leaderSlug} · {p.stance === "positive" ? t("positivePost") : t("negativePost")} · <StanceIcon stance="positive" size={20} /> {p.likes} · {new Date(p.createdAt).toLocaleString()}
                  {p.editedAt ? ` · ${t("editedLabel")}` : ""}
                </div>
                {editingId === p.id ? null : (
                  <p style={{ margin: "6px 0 0", fontSize: 14 }}>{p.text}</p>
                )}
              </Link>
              {ownActions(p)}
            </div>
          );
        })
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 12, color: "#6b7280" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: "#10233f" }}>{value}</div>
    </div>
  );
}
