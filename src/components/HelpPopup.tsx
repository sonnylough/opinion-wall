// Opinion Wall — "We need your help" popup.
// Auto-pops ONCE on first homepage open (seen mark lives on the device
// record, lib/device.ts); a manual Points Rules click reopens it. Slim:
// big title + the one important sentence + "More detail" at the very
// bottom. No "join us", no limited-time wording.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { hasSeenHelp, markHelpSeen } from "@/lib/device";

export default function HelpPopup() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!hasSeenHelp()) setOpen(true);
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
        style={{ background: "#fff", borderRadius: 16, maxWidth: 480, width: "100%", padding: 24, boxShadow: "0 20px 60px rgba(0,0,0,.3)" }}
      >
        <h2 style={{ fontSize: 26, margin: "0 0 12px", color: "#10233f" }}>{t("helpTitle")}</h2>
        <p style={{ background: "#e8f5e9", borderRadius: 8, padding: 12, fontSize: 15, fontWeight: 600, lineHeight: 1.5, color: "#14532d" }}>
          {t("helpBrief")}
        </p>
        <p style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>
          If your IP is in a place without freedom of speech, we do not recommend or encourage participation — you are welcome to read only.
        </p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
          <button onClick={dismiss} style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>
            {t("close")}
          </button>
          <Link href="/points" onClick={dismiss} style={{ color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
            {t("moreDetail")} →
          </Link>
        </div>
      </div>
    </div>
  );
}
