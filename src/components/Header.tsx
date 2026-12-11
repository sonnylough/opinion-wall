// Opinion Wall — header.
// Order (Li, 2026-12-05): Language leftmost, then Legal & Rules,
// Points Rules, then black pills: Submit Figure, Sign up, Login.
// Sign up NEVER carries "now" on the header (the "Sign up now" link
// lives only under the anonymous post button). Logged in: avatar +
// name, click -> /profile. Paid surfaces (Supporter Pass button,
// trends) are hidden during the free period (SHOW_PAID_SURFACES=false).

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { LANGUAGES, RTL_LANGS } from "@/lib/i18n";
import { UserAvatar } from "./Avatar";
import { SHOW_PAID_SURFACES } from "@/lib/payments";

// Language panel order = the Muse version's order (6 per row):
// first the original 18, then the 18 added 2026-12-08 (36 total).
const LANG_ORDER = [
  "en", "zh-CN", "zh-TW", "es", "fr", "pt",
  "de", "it", "ru", "uk", "ar", "fa",
  "he", "ja", "ko", "hi", "ta", "vi",
  "th", "id", "tr", "fil", "pl", "nl",
  "el", "ro", "cs", "hu", "sv", "no",
  "da", "fi", "bn", "ur", "ms", "mn",
] as const;

export default function Header() {
  const { t, lang, setLang, user, logout } = useApp();
  const [langOpen, setLangOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const rtl = RTL_LANGS.includes(lang);

  // Esc closes the Language panel (Muse version behaviour).
  useEffect(() => {
    if (!langOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLangOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [langOpen]);

  return (
    <header style={{ borderBottom: "1px solid #e5e7eb", background: "#fff", position: "sticky", top: 0, zIndex: 50 }}>
      <div style={{ maxWidth: 1600, margin: "0 auto", padding: "10px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {/* Logo = home (Li, 2026-12-06): clicking it goes DIRECTLY to the
            homepage. A plain client-side Link is not enough on its own —
            when the homepage is already open with a filter (e.g. a state
            or country filter), the same-route navigation does not remount
            the page, so the filter would stay applied. So the click also
            dispatches "ow:go-home", which the homepage listens for and
            uses to clear its filter/search and reset pagination. */}
        <Link
          href="/"
          aria-label="Opinion Wall — home"
          onClick={() => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ow:go-home")); }}
          style={{ display: "flex", alignItems: "center", textDecoration: "none" }}
        >
          {/* Real logo (Li, 2026-12-06): orange/navy quote icon + Opinion Wall
              wordmark, 215x87 PNG. The image already carries the wordmark,
              so no duplicate text next to it. Height 40 desktop / 36
              mobile (Muse v74: h-9 sm:h-10); width follows the source
              aspect ratio. */}
          <img src="/logo.png" alt="Opinion Wall" className="ow-logo" style={{ width: "auto", display: "block" }} />
        </Link>

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {/* Language — flat 6-per-row GRID panel, exactly like the Muse
              version (2026-12-05 decision): all 36 languages, no tabs, no
              continent titles, no dropdown list. Order is the Muse order:
              en, zh-CN, zh-TW, es, fr, pt, de, it, ru, uk, ar, fa, he, ja,
              ko, hi, ta, vi. Selected = BLACK pill, white text, ✓ below
              the name. Click one to switch; Esc closes; the button toggles. */}
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setLangOpen((v) => !v)}
              aria-label={t("language")}
              aria-expanded={langOpen}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {t("language")} ▾
            </button>
            {langOpen && (
              <div
                role="dialog"
                aria-label={t("language")}
                className={rtl ? "ow-lang-panel ow-lang-panel-rtl" : "ow-lang-panel"}
                style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, boxShadow: "0 10px 30px rgba(0,0,0,.15)", padding: 16, zIndex: 60 }}
              >
                <div className="ow-lang-grid">
                  {LANG_ORDER.map((code) => {
                    const l = LANGUAGES.find((x) => x.code === code)!;
                    const active = l.code === lang;
                    return (
                      <button
                        key={l.code}
                        onClick={() => { setLang(l.code); setLangOpen(false); }}
                        aria-pressed={active}
                        style={{
                          textAlign: "center", padding: "10px 6px", borderRadius: 10, cursor: "pointer",
                          fontSize: 14, minWidth: 0,
                          border: active ? "none" : "1px solid #e5e7eb",
                          background: active ? "#111827" : "#fff",
                          color: active ? "#fff" : "#111827",
                          fontWeight: active ? 700 : 400,
                        }}
                      >
                        <span className="ow-lang-name" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.native}</span>
                        <span className="ow-lang-label" style={{ display: "block", fontSize: 12, color: active ? "rgba(255,255,255,.75)" : "#6b7280", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.label}</span>
                        {active && <span style={{ display: "block", fontSize: 12, lineHeight: 1.4 }}>✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <Link href="/legal" className="ow-nav-desktop" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("legal")}</Link>
          {/* Weekly PK Events (Li, 2026-12-10): one head-to-head PK per week. */}
          <Link href="/events" className="ow-nav-desktop" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("events")}</Link>
          {/* Popup temporarily disabled (Li, 2026-12-10): Points Rules
              goes straight to the full /points page instead of
              opening the popup. */}
          <Link href="/points" className="ow-nav-desktop" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("pointsRules")}</Link>
          <Link href="/submit" className="ow-nav-desktop" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>+ {t("submitFigure")}</Link>
          {/* Owner-only admin backend (Li, 2026-12-07): the header shows
              it only to the site owner; the page itself enforces it too. */}
          {user?.isOwner && (
            <Link href="/admin" className="ow-nav-desktop" style={{ fontSize: 14, color: "#10233f", textDecoration: "none", padding: "8px 6px" }}>{t("admin")}</Link>
          )}

          {user ? (
            <>
              <Link href="/profile" aria-label="View my profile" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", color: "#10233f", fontWeight: 600, fontSize: 14 }}>
                <UserAvatar name={user.name} size={28} />
                <span>{user.name}</span>
              </Link>
              <button onClick={logout} className="ow-nav-desktop" style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}>{t("logout")}</button>
            </>
          ) : (
            <>
              <Link href="/signup" className="ow-nav-desktop" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>{t("signUp")}</Link>
              <Link href="/login" style={{ padding: "8px 14px", borderRadius: 8, background: "#111827", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>{t("login")}</Link>
            </>
          )}

          <button
            className="ow-hamburger"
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
          <Link href="/events" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("events")}</Link>
          {/* Popup temporarily disabled (Li, 2026-12-10): Points Rules
              goes straight to the full /points page instead of
              opening the popup. */}
          <Link href="/points" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("pointsRules")}</Link>
          <Link href="/submit" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>+ {t("submitFigure")}</Link>
          {user?.isOwner && (
            <Link href="/admin" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("admin")}</Link>
          )}
          {user ? (
            <Link href="/profile" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("myProfile")}</Link>
          ) : (
            <Link href="/signup" onClick={() => setMenuOpen(false)} style={{ padding: "10px 4px", textDecoration: "none", color: "#10233f" }}>{t("signUp")}</Link>
          )}
          {user && (
            <button
              onClick={() => { setMenuOpen(false); logout(); }}
              style={{ padding: "10px 4px", background: "none", border: "none", cursor: "pointer", color: "#10233f", textAlign: "left", fontSize: 16, fontFamily: "inherit" }}
            >
              {t("logout")}
            </button>
          )}
          {SHOW_PAID_SURFACES && <span style={{ padding: "10px 4px", color: "#9ca3af" }}>★ Supporter Pass</span>}
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  const { t } = useApp();
  // Compact footer (Li, 2026-12-06): <p> carries the browser's default
  // 1em top/bottom margins, which left a big gap between the donations
  // paragraph and the "Opinion Wall · opinionwall.net" line. Reset them
  // and use a single small flex gap instead.
  // Badge: no whiteSpace nowrap — the long text must wrap on phones
  // instead of overflowing and getting cut off.
  return (
    <footer style={{ borderTop: "1px solid #e5e7eb", marginTop: 24, padding: "16px", fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>
      <div style={{ maxWidth: 1600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 6 }}>
        <p style={{ margin: 0 }}>
          {t("footerDisclaimer")}
        </p>
        <p style={{ margin: 0 }}>
          <span style={{ display: "inline-block", border: "1px solid #d97706", color: "#d97706", borderRadius: 999, padding: "4px 12px", fontWeight: 700, fontSize: 11, letterSpacing: "0.025em" }}>
            {t("footerBadge")}
          </span>
        </p>
        <p style={{ margin: 0 }}>
          {t("footerDonations")}
        </p>
        <p style={{ margin: 0 }}>{t("footerOperated")}</p>
      </div>
    </footer>
  );
}
