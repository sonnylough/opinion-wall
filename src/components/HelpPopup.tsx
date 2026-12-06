// Opinion Wall — "We need your help" popup.
// Auto-pops ONCE on first homepage open (seen mark lives on the device
// record, lib/device.ts); a manual Points Rules click reopens it via the
// "ow:open-help" window event (Header dispatches it). Layout matches the
// Muse reference exactly: serif title + ✕ top-right, GREEN box with the
// bold dark-green brief, GREY box with the safety note, full-width BLACK
// PILL "More detail →" to /points. No separate Close button, no plain
// IP note outside the grey box.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { hasSeenHelp, markHelpSeen } from "@/lib/device";

export default function HelpPopup() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener("ow:open-help", reopen);
    // Auto-pop ONCE, on the homepage only (first homepage open). The
    // manual reopen (Points Rules -> "ow:open-help") works from any page.
    const isHome = window.location.pathname.replace(/\/$/, "") === "";
    if (isHome && !hasSeenHelp()) setOpen(true);
    return () => window.removeEventListener("ow:open-help", reopen);
  }, []);

  if (!open) return null;
  const dismiss = () => {
    markHelpSeen();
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
