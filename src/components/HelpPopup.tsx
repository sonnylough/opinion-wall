// Opinion Wall — "We need your help" popup.
// Auto-pops on EVERY homepage visit, but ONLY when logged out
// (Li, 2026-12-09: "每次都显示" + "只要不在登录状态下就需要显示").
// Logged-in users never see it — they already registered.
// Waits for auth to settle (authReady) so a logged-in user never
// sees the popup flash while the session is still loading.
// A manual Points Rules click reopens it via the "ow:open-help"
// window event (Header dispatches it). Layout matches the
// Muse reference exactly: serif title + ✕ top-right, GREEN box with the
// bold dark-green brief, GREY box with the safety note, full-width BLACK
// PILL "More detail →" to /points. No separate Close button, no plain
// IP note outside the grey box.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";

// Temporarily disabled (Li, 2026-12-10 19:30: "暂时disable").
// Flip back to false to re-enable the popup. While disabled the
// component renders nothing and ignores the "ow:open-help" event,
// so the homepage never pops it and Points Rules goes straight to
// /points (see Header).
const POPUP_DISABLED = true;

export default function HelpPopup() {
  const { t, user, authReady } = useApp();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (POPUP_DISABLED) return null;

  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener("ow:open-help", reopen);
    return () => window.removeEventListener("ow:open-help", reopen);
  }, []);

  useEffect(() => {
    // Auto-pop on every homepage visit, logged-out only. The pathname
    // dep makes it fire again on client-side navigation back home.
    if (!authReady) return;
    const isHome = (pathname || "").replace(/\/$/, "") === "";
    if (isHome && !user) setOpen(true);
  }, [authReady, user, pathname]);

  if (!open) return null;
  const dismiss = () => {
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-label="We need your help"
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,.45)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 80, padding: 16,
      }}
      onClick={dismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 10, maxWidth: 448, width: "100%", padding: 20, boxShadow: "0 20px 60px rgba(0,0,0,.3)", position: "relative" }}
      >
        <button
          onClick={dismiss}
          aria-label="Close"
          style={{ position: "absolute", top: 12, right: 12, border: "none", background: "transparent", fontSize: 20, cursor: "pointer", color: "#6b7280", lineHeight: 1 }}
        >
          ✕
        </button>
        {/* Muse v74 popup title: Noto Serif SC, 30px, weight 900. */}
        <h2 style={{ fontFamily: "'Noto Serif SC', 'Songti SC', 'SimSun', serif", fontSize: 30, fontWeight: 900, lineHeight: 1.25, margin: "0 24px 16px 0", color: "#10233f" }}>{t("helpTitle")}!</h2>
        <p style={{ background: "#f0fdf4", borderRadius: 8, padding: "10px 12px", fontSize: 16, fontWeight: 700, lineHeight: 1.5, color: "#15803d", margin: "0 0 12px" }}>
          {t("helpBrief")}
        </p>
        <p style={{ background: "#f3f1ec", borderRadius: 8, padding: "8px 12px", fontSize: 12, lineHeight: 1.55, color: "#374151", margin: "0 0 16px" }}>
          {t("helpIpNote")}
        </p>
        <Link
          href="/points"
          onClick={dismiss}
          style={{ display: "block", textAlign: "center", background: "#111827", color: "#fff", fontWeight: 700, textDecoration: "none", borderRadius: 999, padding: "10px 16px", fontSize: 14 }}
        >
          {t("moreDetail")} →
        </Link>
      </div>
    </div>
  );
}
