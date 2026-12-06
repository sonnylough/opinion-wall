// Opinion Wall — Profile page.
// Click the header username/avatar to enter. Shows the three status
// blocks (Novice reviewer · 0 XP / Ad-free · logged in / Paid membership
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

const KIND_LABEL: Record<string, string> = {
  nomination: "Valid nomination approved",
  portrait: "Portrait approved",
  "liked-reason": "Reason reached 10 likes",
  "redeem-pro": "Redeemed 30 days Pro",
};

export default function ProfilePage() {
  const { t, user, myPosts, lang, pointsEvents, redeemProPoints, authReady, backendConfigured } = useApp();
  const [redeemMsg, setRedeemMsg] = useState("");
  const [redeeming, setRedeeming] = useState(false);

  if (!authReady) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px", textAlign: "center" }}>
        <p style={{ color: "#6b7280" }}>Loading…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px", textAlign: "center" }}>
        <h1 style={{ color: "#10233f" }}>{t("myProfile")}</h1>
        <p style={{ color: "#6b7280" }}>Please log in to view your profile.</p>
        <Link href="/login" style={{ display: "inline-block", padding: "10px 20px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 600 }}>
          {t("login")}
        </Link>
        {!backendConfigured && (
          <p style={{ color: "#6b7280", fontSize: 13, marginTop: 16 }}>
            The backend is not connected yet, so login is unavailable.
          </p>
        )}
      </div>
    );
  }

  const level = user.points >= 100 ? "Gold reviewer" : user.points >= 30 ? "Experienced reviewer" : t("noviceReviewer");
  const xp = user.points;
  const certProgress = Math.min(5, user.nominations);
  const proActive = user.proUntil ? new Date(user.proUntil).getTime() > Date.now() : false;
  const pointsToGo = Math.max(0, 100 - user.points);

  const redeem = async () => {
    setRedeemMsg("");
    setRedeeming(true);
    const res = await redeemProPoints();
    setRedeeming(false);
    if (!res.ok) { setRedeemMsg(res.error || "Redemption failed."); return; }
    setRedeemMsg(`Pro activated until ${res.proUntil ? new Date(res.proUntil).toLocaleDateString() : ""}. 100 points were spent.`);
  };

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>Home</Link>
        {" › "}
        <span style={{ color: "#111827", fontWeight: 600 }}>{t("myProfile")}</span>
      </nav>

      <div style={{ display: "flex", gap: 16, alignItems: "center", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20 }}>
        <UserAvatar name={user.name} size={72} />
        <div>
          <h1 style={{ margin: 0, fontSize: 26, color: "#10233f" }}>{user.name}</h1>
          <p style={{ margin: "4px 0", color: "#6b7280", fontSize: 14 }}>{user.email} · Member</p>
          <p style={{ margin: "4px 0", color: "#6b7280", fontSize: 13 }}>Member since {new Date(user.createdAt).toLocaleDateString()}</p>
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
        <div style={{ background: "#ea580c", color: "#fff", borderRadius: 12, padding: 16, fontWeight: 700 }}>
          {t("noviceReviewer")} · {xp} XP
        </div>
        <div style={{ background: "#16a34a", color: "#fff", borderRadius: 12, padding: 16, fontWeight: 700 }}>
          {t("adFreeLoggedIn")}
        </div>
        <div style={{ background: "#6b7280", color: "#fff", borderRadius: 12, padding: 16, fontWeight: 700 }}>
          {t("paidComingSoon")}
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
          5 valid nominations certify you as a Contributor and lift the daily nomination limit.
        </p>
      </div>

      {/* Redeem Pro with points */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginTop: 16 }}>
        <b>{t("redeemPro")}</b>
        <p style={{ fontSize: 13, color: "#6b7280", margin: "6px 0 12px" }}>
          Points are earned by contributing (valid nomination +20, approved portrait +10, reason at 10 likes +15).
          Points never buy votes and never buy ranking — they only redeem Pro time. Paid Pro ($4.99/month) is separate and not charged during the free period.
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
          {redeeming ? "Redeeming…" : user.points >= 100 ? t("redeemPro") : `${pointsToGo} ${t("pointsNeeded")} (100)`}
        </button>
        {redeemMsg && <p style={{ fontSize: 13, margin: "8px 0 0", color: redeemMsg.includes("activated") ? "#15803d" : "#dc2626" }}>{redeemMsg}</p>}
      </div>

      {/* Points history */}
      <h2 style={{ margin: "24px 0 12px", color: "#10233f" }}>{t("pointsHistory")}</h2>
      {pointsEvents.length === 0 ? (
        <p style={{ color: "#9ca3af" }}>No points events yet. Nominate a figure, complete a portrait, or write a reason that earns 10 likes.</p>
      ) : (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden" }}>
          {pointsEvents.map((e) => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderBottom: "1px solid #f3f4f6", fontSize: 14 }}>
              <span>{KIND_LABEL[e.kind] || e.kind}</span>
              <span style={{ color: "#6b7280", fontSize: 13 }}>{new Date(e.createdAt).toLocaleString()}</span>
              <b style={{ color: e.points >= 0 ? "#15803d" : "#dc2626", minWidth: 52, textAlign: "right" }}>
                {e.points >= 0 ? `+${e.points}` : e.points}
              </b>
            </div>
          ))}
        </div>
      )}

      <h2 style={{ margin: "24px 0 12px", color: "#10233f" }}>{t("myPosts")} ({myPosts.length})</h2>
      {myPosts.length === 0 ? (
        <p style={{ color: "#9ca3af" }}>{t("noPostsYet")}</p>
      ) : (
        myPosts.map((p) => {
          const leader = getLeader(p.leaderSlug);
          return (
            <Link key={p.id} href={`/leader/${p.leaderSlug}/`} style={{ display: "block", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 10, textDecoration: "none", color: "inherit" }}>
              <div style={{ fontSize: 13, color: "#6b7280" }}>
                {leader ? leaderName(leader, lang) : p.leaderSlug} · {p.stance === "positive" ? "Positive post" : "Negative post"} · 👍 {p.likes} · {new Date(p.createdAt).toLocaleString()}
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 14 }}>{p.text}</p>
            </Link>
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
