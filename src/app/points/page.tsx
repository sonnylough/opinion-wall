// Opinion Wall — Points Rules page.
// Contribution is free forever; points reward contribution and redeem Pro
// analytics (100 points = 30 days Pro). Points never buy votes or ranking.

"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import SupporterCard from "@/components/SupporterCard";

export default function PointsPage() {
  const { t, user } = useApp();
  // Reference copy puts the lead-in in bold ("Post without the 15-second
  // ad: ..."). Split at the first ": " — values without one render as-is.
  const lead = (text: string) => {
    const i = text.indexOf(": ");
    if (i < 0) return <>{text}</>;
    return (
      <>
        <b>{text.slice(0, i)}:</b> {text.slice(i + 2)}
      </>
    );
  };
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", fontSize: 30, margin: "0 0 12px" }}>{t("pointsRules")}</h1>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.65, margin: "0 0 16px" }}>{t("pointsIntro")}</p>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151", margin: "0 0 16px" }}>
        {t("helpIpNote")}
      </p>
      {!user ? (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 16, marginBottom: 24 }}>
          <p style={{ fontSize: 14, color: "#374151", margin: "0 0 12px" }}>{t("pointsNotLoggedIn")}</p>
          <Link href="/signup" style={{ display: "inline-block", padding: "10px 22px", borderRadius: 999, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>{t("logInSignUp")}</Link>
        </div>
      ) : (
        <p style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12, marginBottom: 24 }}>
          {t("points")}: <b>{user.points}</b> · {t("nominations")}: <b>{user.nominations}</b> · {t("certification")}: <b>{user.certified ? "Certified Contributor ★" : `${t("notCertified")} · ${Math.min(5, user.nominations)}/5`}</b>
          {user.proUntil && new Date(user.proUntil).getTime() > Date.now() && (
            <> · {t("proUntil")}: <b>{new Date(user.proUntil).toLocaleDateString()}</b></>
          )}
        </p>
      )}
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>1. {t("pointsS1Title")}</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", lineHeight: 1.9, fontSize: 15, color: "#374151" }}>
        <li><span style={{ color: "#15803d", fontWeight: 700 }}>✓</span> {lead(t("pointsFreePost"))}</li>
        <li><span style={{ color: "#15803d", fontWeight: 700 }}>✓</span> {lead(t("pointsFreeNominate"))}</li>
        <li><span style={{ color: "#15803d", fontWeight: 700 }}>✓</span> {lead(t("pointsFreeOrgTags"))}</li>
        <li><span style={{ color: "#15803d", fontWeight: 700 }}>✓</span> {lead(t("pointsFreeReasons"))}</li>
      </ul>
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>2. {t("pointsS2Title")}</h2>
      <ul style={{ lineHeight: 1.9, fontSize: 15, color: "#374151", margin: "0 0 8px" }}>
        <li><b>+20</b> {lead(t("pointsEarnNomination"))}</li>
        <li><b>+10</b> {lead(t("pointsEarnPortrait"))}</li>
        <li><b>+15</b> {lead(t("pointsEarnLiked"))}</li>
      </ul>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.6 }}>{t("pointsS2Note")}</p>
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>3. {t("pointsS3Title")}</h2>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.6 }}>{t("pointsS3Body")}</p>
      <ul style={{ lineHeight: 1.9, fontSize: 15, color: "#374151", margin: "0 0 8px" }}>
        <li>{t("pointsS3Item1")}</li>
        <li>{t("pointsS3Item2")}</li>
        <li>{t("pointsS3Item3")}</li>
      </ul>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151" }}>
        {t("pointsS3PaidNote")}
      </p>
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>4. {t("pointsS4Title")}</h2>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.6 }}>New accounts may nominate at most 3 figures per day. After 5 valid nominations you become a Certified Contributor and the daily limit is lifted.</p>
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>5. {t("pointsS5Title")}</h2>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.6 }}>Points cannot buy votes and cannot buy ranking. Points are never sold, never purchased, never transferred.</p>
      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>6. {t("pointsS6Title")}</h2>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.6 }}>Nominate by name or Wikipedia link only — never upload a local image. The backend checks the figure against Wikipedia / Wikidata, dedupes by Wikidata QID, and uses a portrait only when its license is public domain, CC0 or CC BY. Never suggest a copyrighted photo — news photos, social-media photos and search-engine results are not allowed. Many figures have no Wikipedia page and no free portrait; if no free portrait exists, the figure keeps its single-character name card. AI portraits must be a faithful likeness in a clearly illustrated / artistic portrait style — never a photorealistic fake photo, never a cartoon or caricature — and must be text-to-image only: never redraw a copyrighted news photograph (Reuters, AP, Getty, AFP). <Link href="/portrait-guide" style={{ color: "#2563eb", textDecoration: "none" }}>See the portrait standards &amp; examples.</Link> Rejected nominations come back with a reason.</p>
      <SupporterCard />
    </div>
  );
}
