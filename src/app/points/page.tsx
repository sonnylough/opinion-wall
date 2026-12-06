// Opinion Wall — Points Rules page.
// Contribution is free forever; points reward contribution and redeem Pro
// analytics (100 points = 30 days Pro). Points never buy votes or ranking.

"use client";

import { useApp } from "@/lib/store";
import SupporterCard from "@/components/SupporterCard";

export default function PointsPage() {
  const { t, user } = useApp();
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <h1 style={{ color: "#10233f" }}>{t("pointsRules")}</h1>
      <p style={{ background: "#e8f5e9", borderRadius: 8, padding: 12, fontWeight: 600, color: "#14532d" }}>
        {t("helpBrief")}
      </p>
      {user && (
        <p style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12 }}>
          {t("points")}: <b>{user.points}</b> · {t("nominations")}: <b>{user.nominations}</b> · {t("certification")}: <b>{user.certified ? "Certified Contributor ★" : `${t("notCertified")} · ${Math.min(5, user.nominations)}/5`}</b>
          {user.proUntil && new Date(user.proUntil).getTime() > Date.now() && (
            <> · {t("proUntil")}: <b>{new Date(user.proUntil).toLocaleDateString()}</b></>
          )}
        </p>
      )}
      <h2>1. Free to contribute, forever</h2>
      <p>Registering, nominating figures and posting reasons cost nothing and never deduct points — not today, and never in the future. Points can only be earned by contributing. Registration is free during the launch period (the first 1–3 months while the site gathers users and data); no payment is collected in this period.</p>
      <h2>2. How to earn points</h2>
      <ul>
        <li>Valid nomination of a figure: <b>+20</b></li>
        <li>Completing a public-domain portrait for a nominated figure: <b>+10</b></li>
        <li>A reason reaching 10 likes: <b>+15</b></li>
      </ul>
      <p>Every award is written to your points history (see your profile) and added to your balance. Nothing is awarded silently.</p>
      <h2>3. What points redeem</h2>
      <p><b>100 points = 30 days of Pro</b> (30/90-day support-rate trends, radar history, CSV export). Redeem from your profile — the button is enabled at 100 points and shows exactly how many points you still need. Redeeming spends 100 points and extends your Pro expiry by 30 days. Paid Pro subscription is $4.99/month when payments open — payment is NOT connected in the free period.</p>
      <h2>4. Certified Contributor</h2>
      <p>New accounts may nominate at most 3 figures per day. After 5 valid nominations you become a Certified Contributor and the daily limit is lifted.</p>
      <h2>5. What points cannot do</h2>
      <p>Points cannot buy votes and cannot buy ranking. Points are never sold, never purchased, never transferred.</p>
      <h2>6. Nomination compliance</h2>
      <p>Nominate by name or Wikipedia link only — never upload a local image. The backend checks the figure against Wikipedia / Wikidata, dedupes by Wikidata QID, and uses a portrait only when its license is public domain, CC0 or CC BY. Rejected nominations come back with a reason.</p>
      <p style={{ color: "#6b7280", fontSize: 13 }}>
        If your IP is in a place without freedom of speech, this platform does not recommend or encourage participation. You are welcome to read only.
      </p>
      <SupporterCard />
    </div>
  );
}
