// Opinion Wall — portrait standards & examples.
// The formal portrait standard (Li, 2026-12-06, REVISED 2026-12-06
// 18:50 — the earlier photorealistic rule is REVERSED): AI portraits
// must be a faithful likeness in a clearly illustrated / artistic
// portrait style — like a painted portrait — NOT a photorealistic fake
// photo (deepfake / election-law risk), and NOT a cartoon or
// caricature. No deliberate uglification, no beautification that
// changes the person's identity, no fake news scenes (protests,
// courtrooms, war, historical events). AI portraits must be
// text-to-image only — never redraw a copyrighted news photograph.
// Specs: 1:1 square or 3:4 portrait, face 50%+ of the frame, minimum
// 512 x 512 px for upload (the 3:4 detail display needs 960 x 1280
// px), recommended 1200 x 1600 px or larger, JPEG/PNG/WebP, max 5MB,
// no watermark, no text. The example images show a fictional person
// created for this guide, not a real leader.

"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";

const SPECS = [
  "guideSpecAspect",
  "guideSpecMin",
  "guideSpecRec",
  "guideSpecFormat",
  "guideSpecStyle",
  "guideSpecFrame",
  "guideSpecBg",
  "guideSpecScene",
  "guideSpecImg2Img",
  "guideSpecText",
  "guideSpecCopyright",
] as const;

const CHECKS: { key: "guideCheckPhoto" | "guideCheckCartoon" | "guideCheckCaricature" | "guideCheckBeautify" | "guideCheckPhotoreal" | "guideCheckScene" | "guideCheckImg2Img" | "guideCheckAspect" | "guideCheckCopyright" | "guideCheckText"; pass: boolean }[] = [
  { key: "guideCheckPhoto", pass: true },
  { key: "guideCheckCartoon", pass: false },
  { key: "guideCheckCaricature", pass: false },
  { key: "guideCheckBeautify", pass: false },
  { key: "guideCheckPhotoreal", pass: false },
  { key: "guideCheckScene", pass: false },
  { key: "guideCheckImg2Img", pass: false },
  { key: "guideCheckAspect", pass: false },
  { key: "guideCheckCopyright", pass: false },
  { key: "guideCheckText", pass: false },
];

export default function PortraitGuidePage() {
  const { t } = useApp();
  // Spec rows are "Label — value": bold the label, like the Points page.
  const specLead = (text: string) => {
    const i = text.indexOf(" — ");
    if (i < 0) return <>{text}</>;
    return (
      <>
        <b>{text.slice(0, i)}:</b> {text.slice(i + 3)}
      </>
    );
  };
  const badge = (pass: boolean) => (
    <span
      style={{
        display: "inline-block", padding: "2px 10px", borderRadius: 999,
        background: pass ? "#dcfce7" : "#fee2e2",
        color: pass ? "#15803d" : "#dc2626",
        fontSize: 12, fontWeight: 800, whiteSpace: "nowrap",
      }}
    >
      {pass ? t("guidePass") : t("guideFail")}
    </span>
  );
  const frame = (children: React.ReactNode, aspect: string) => (
    <div style={{ width: "100%", aspectRatio: aspect, borderRadius: 8, overflow: "hidden", background: "#e5e7eb" }}>
      {children}
    </div>
  );
  const img = (src: string, alt: string) => (
    <img src={src} alt={alt} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
  );
  return (
    <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
      <nav style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}
        <span style={{ color: "#111827", fontWeight: 600 }}>{t("guideTitle")}</span>
      </nav>

      <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", fontSize: 30, margin: "0 0 12px" }}>{t("guideTitle")}</h1>
      <p style={{ color: "#374151", fontSize: 15, lineHeight: 1.65, margin: "0 0 24px" }}>{t("guideIntro")}</p>

      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>{t("guideStandardTitle")}</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", lineHeight: 1.9, fontSize: 15, color: "#374151" }}>
        {SPECS.map((k) => (
          <li key={k}>• {specLead(t(k))}</li>
        ))}
      </ul>

      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>{t("guideChecklistTitle")}</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", lineHeight: 2, fontSize: 15, color: "#374151" }}>
        {CHECKS.map((c) => (
          <li key={c.key} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {badge(c.pass)}
            <span>{t(c.key)}</span>
          </li>
        ))}
      </ul>

      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>{t("guideGuideTitle")}</h2>
      <h3 style={{ color: "#10233f", fontSize: 16, margin: "16px 0 6px" }}>{t("guideGuideSourcesTitle")}</h3>
      <ul style={{ listStyle: "disc", paddingLeft: 22, margin: "0 0 8px", lineHeight: 1.7, fontSize: 15, color: "#374151" }}>
        <li>{t("guideGuideSourcesA")}</li>
        <li>{t("guideGuideSourcesB")}</li>
      </ul>
      <h3 style={{ color: "#10233f", fontSize: 16, margin: "16px 0 6px" }}>{t("guideGuideLikenessTitle")}</h3>
      <ul style={{ listStyle: "disc", paddingLeft: 22, margin: "0 0 8px", lineHeight: 1.7, fontSize: 15, color: "#374151" }}>
        <li>{t("guideGuideLikenessA")}</li>
        <li>{t("guideGuideLikenessB")}</li>
        <li>{t("guideGuideLikenessC")}</li>
      </ul>
      <h3 style={{ color: "#10233f", fontSize: 16, margin: "16px 0 6px" }}>{t("guideGuideTechTitle")}</h3>
      <ul style={{ listStyle: "disc", paddingLeft: 22, margin: "0 0 8px", lineHeight: 1.7, fontSize: 15, color: "#374151" }}>
        <li>{t("guideGuideTechA")}</li>
        <li>{t("guideGuideTechB")}</li>
      </ul>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151", margin: "12px 0 0" }}>
        {t("guideGuidePointsNote")}
      </p>

      <h2 style={{ color: "#10233f", fontSize: 20, margin: "24px 0 8px" }}>{t("guideExamplesTitle")}</h2>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151", margin: "0 0 16px" }}>
        {t("guideFictionalNote")}
      </p>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(img("/portrait-guide/portrait-example-qualified.webp", "Qualified portrait example"), "3 / 4")}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(true)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guideQualifiedCaption")}</p>
        </div>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(img("/portrait-guide/portrait-example-cartoon.webp", "Cartoon portrait example"), "3 / 4")}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(false)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guideCartoonCaption")}</p>
        </div>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(img("/portrait-guide/portrait-example-caricature.webp", "Caricature portrait example"), "3 / 4")}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(false)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guideCaricatureCaption")}</p>
        </div>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(img("/portrait-guide/portrait-example-photorealistic.webp", "Photorealistic fake photo example"), "3 / 4")}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(false)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guidePhotorealCaption")}</p>
        </div>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(img("/portrait-guide/portrait-example-qualified.webp", "Wrong aspect ratio example"), "16 / 9")}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(false)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guideAspectCaption")}</p>
        </div>
        <div style={{ flex: "0 1 260px", minWidth: 220 }}>
          {frame(
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f3f4f6" }}>
              <span style={{ fontSize: 64, color: "#dc2626", fontWeight: 800 }}>✕</span>
            </div>,
            "3 / 4",
          )}
          <p style={{ margin: "8px 0 0", display: "flex", alignItems: "center", gap: 8 }}>{badge(false)}</p>
          <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "6px 0 0" }}>{t("guideCopyrightCaption")}</p>
        </div>
      </div>
    </div>
  );
}
