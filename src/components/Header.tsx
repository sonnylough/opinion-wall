// Opinion Wall — header.
// Order (Li, 2026-12-05): Language leftmost, then Legal & Rules,
// Points Rules, then black pills: Submit Figure, Sign up, Login.
// Sign up NEVER carries "now" on the header (the "Sign up now" link
// lives only under the anonymous post button). Logged in: avatar +
// name, click -> /profile. Paid surfaces (Supporter Pass button,
// trends) are hidden during the free period (SHOW_PAID_SURFACES=false).

"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { LANGUAGES, RTL_LANGS } from "@/lib/i18n";
import { UserAvatar } from "./Avatar";
import { SHOW_PAID_SURFACES } from "@/lib/payments";

export default function Header() {
  const { t, lang, setLang, user, logout } = useApp();
  const [langOpen, setLangOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const rtl = RTL_LANGS.includes(lang);

  return (
    <header style={{ borderBottom: "1px solid #e5e7eb", background: "#fff", position: "sticky", top: 0, zIndex: 50 }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "10px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Link href="/" aria-label="Opinion Wall — home" style={{ display: "flex", alignItems: "center", textDecoration: "none" }}>
          {/* Real logo (Li, 2026-12-06): orange/navy quote icon + Opinion Wall
              wordmark, 215x87 PNG. The image already carries the wordmark,
              so no duplicate text next to it. Height 28 keeps it in line
              with the header; width follows the source aspect ratio. */}
          <img src="/logo.png" alt="Opinion Wall" style={{ height: 28, width: "auto", display: "block" }} />
        </Link>

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {/* Language — flat list of all 18, no continent grouping */}
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setLangOpen((v) => !v)}
              aria-label={t("language")}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              🌐 {LANGUAGES.find((l) => l.code === lang)?.native} ▾
            </button>
            {langOpen && (
              <div style={{ position: "absolute", right: rtl ? undefined : 0, left: rtl ? 0 : undefined, top: "110%", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,.15)", padding: 8, minWidth: 220, zIndex: 60 }}>
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => { setLang(l.code); setLangOpen(false); }}
                    style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", border: "none", background: l.code === lang ? "#e4f1fa" : "transparent", borderRadius: 6, cursor: "pointer", fontSize: 14 }}
                  >
                    {l.native} <span style={{ color: "#6b7280" }}>· {l.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Link href="/legal" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("legal")}</Link>
          <Link href="/points" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("pointsRules")}</Link>
          <Link href="/submit" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>+ {t("submitFigure")}</Link>

          {user ? (
            <>
              <Link href="/profile" aria-label="View my profile" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", color: "#10233f", fontWeight: 600, fontSize: 14 }}>
                <UserAvatar name={user.name} size={28} />
                <span>{user.name}</span>
              </Link>
              <button onClick={logout} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}>{t("logout")}</button>
            </>
          ) : (
            <>
              <Link href="/signup" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>{t("signUp")}</Link>
              <Link href="/login" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>{t("login")}</Link>
            </>
          )}

          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 16 }}
          >
            ☰
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav style={{ borderTop: "1px solid #e5e7eb", padding: "8px 16px", display: "flex", flexDirection: "column", gap: 4, background: "#fff" }}>
          <Link href="/legal" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("legal")}</Link>
          <Link href="/points" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("pointsRules")}</Link>
          <Link href="/submit" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>+ {t("submitFigure")}</Link>
          {user ? (
            <Link href="/profile" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("myProfile")}</Link>
          ) : (
            <Link href="/signup" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("signUp")}</Link>
          )}
          {SHOW_PAID_SURFACES && <span style={{ padding: "10px 4px", color: "#9ca3af" }}>★ Supporter Pass</span>}
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer style={{ borderTop: "1px solid #e5e7eb", marginTop: 48, padding: "24px 16px", fontSize: 13, color: "#6b7280", lineHeight: 1.6 }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <p>
          All opinions expressed here are solely those of their individual authors and do not represent the views of this platform.
          Nothing here is a verified factual claim unless accompanied by a cited official source.
          This site is an interactive computer service; user-generated content is provided under the protection of Section 230 of the U.S. Communications Decency Act.
        </p>
        <p>
          100% Independent &amp; Neutral · Zero Donations or Political Funding Accepted · Scores Cannot Be Bought.
          This platform does not accept donations or funding of any kind, in order to remain neutral and independent.
          To remain neutral, this platform does not accept or play any political advertising.
        </p>
        <p>Opinion Wall · opinionwall.net · Operated in the United States, U.S. law applies.</p>
      </div>
    </footer>
  );
}
