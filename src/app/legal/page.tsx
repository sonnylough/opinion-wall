// Opinion Wall — Legal & Rules page (Muse v74, verbatim).
// 9 sections, all prose paragraphs — the previous deploy build wrongly
// condensed this into numbered lists. The English text is copied exactly
// from the Muse version and lives in src/lib/i18n.ts as the legalS* keys
// (legalS1Title … legalS9P2), translated in all 36 interface languages.
// Section 9 is the Taiwan election blackout (Li, 2026-12-09).
// The safety note at the top is translated (helpIpNote) — the page is a
// client component so it can follow the selected interface language.
"use client";

import { useApp } from "@/lib/store";
import type { StringKey } from "@/lib/i18n";

// Section titles + paragraphs live in src/lib/i18n.ts as legalS* keys
// (legalS1Title … legalS9P2), translated in all 36 languages.
const SECTIONS: { titleKey: StringKey; bodyKeys: StringKey[] }[] = [
  { titleKey: "legalS1Title", bodyKeys: ["legalS1P1", "legalS1P2", "legalS1P3", "legalS1P4", "legalS1P5", "legalS1P6", "legalS1P7", "legalS1P8"] },
  { titleKey: "legalS2Title", bodyKeys: ["legalS2P1", "legalS2P2", "legalS2P3", "legalS2P4", "legalS2P5"] },
  { titleKey: "legalS3Title", bodyKeys: ["legalS3P1", "legalS3P2", "legalS3P3", "legalS3P4", "legalS3P5", "legalS3P6", "legalS3P7"] },
  { titleKey: "legalS4Title", bodyKeys: ["legalS4P1", "legalS4P2"] },
  { titleKey: "legalS5Title", bodyKeys: ["legalS5P1", "legalS5P2", "legalS5P3"] },
  { titleKey: "legalS6Title", bodyKeys: ["legalS6P1", "legalS6P2", "legalS6P3", "legalS6P4", "legalS6P5", "legalS6P6", "legalS6P7"] },
  { titleKey: "legalS7Title", bodyKeys: ["legalS7P1", "legalS7P2", "legalS7P3"] },
  { titleKey: "legalS8Title", bodyKeys: ["legalS8P1", "legalS8P2"] },
  { titleKey: "legalS9Title", bodyKeys: ["legalS9P1", "legalS9P2"] },
];

const cardStyle: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: 12,
  padding: 20,
  marginBottom: 16,
};

const pStyle: React.CSSProperties = {
  margin: "10px 0 0",
  fontSize: 14,
  lineHeight: 1.7,
  color: "#4b5563",
};

export default function LegalPage() {
  const { t } = useApp();
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <h1
        className="ow-serif"
        style={{ fontSize: 24, fontWeight: 800, color: "#10233f", margin: "0 0 12px" }}
      >
        Legal &amp; Rules
      </h1>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151", margin: "0 0 16px" }}>
        {t("helpIpNote")}
      </p>
      {SECTIONS.map((s) => (
        <section key={s.titleKey} style={cardStyle}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#111827" }}>{t(s.titleKey)}</h2>
          {s.bodyKeys.map((k, i) => (
            <p key={i} style={pStyle}>{t(k)}</p>
          ))}
        </section>
      ))}
      <p style={{ fontSize: 12, color: "#9ca3af", textAlign: "center", margin: "8px 0 0" }}>
        {t("rulesVersionNote")}
      </p>
    </div>
  );
}
