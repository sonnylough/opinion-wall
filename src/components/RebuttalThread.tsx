// Opinion Wall — same-camp follow-ups under a reason (Support only).
// Quote-Rebuttal (Li, 2026-12-06): cross-camp rebuttals are NO LONGER
// follow-ups — they are main posts on the opposite side (via the
// ⚔️ Rebut button, which carries rebutting_id, counts as 1 vote and uses
// the author's one-post-per-leader quota). So this thread shows Support
// follow-ups only; a 'rebuttal' follow-up, if one somehow exists in the
// DB, is hidden here (it belongs in the opposite wall as a main post).
// Follow-ups never count toward PROS% / CONS%.

"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import { UserAvatar, GhostAvatar } from "./Avatar";

export default function RebuttalThread({
  reasonId, parentStance,
}: {
  reasonId: string;
  parentStance: "positive" | "negative";
}) {
  const { rebuttals, addRebuttalTo, lang, t } = useApp();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  // Support follow-ups only (see header comment).
  const list = rebuttals.filter((r) => r.reasonId === reasonId && r.kind === "support");

  const submit = async () => {
    setMsg("");
    setMsgOk(false);
    const err = await addRebuttalTo(reasonId, "support", text);
    if (err) { setMsg(err); return; }
    setText("");
    setMsg(t("followupPosted"));
    setMsgOk(true);
  };

  return (
    <div style={{ marginTop: 10, borderTop: "1px dashed #e5e7eb", paddingTop: 8 }}>
      {list.map((r) => (
        <div key={r.id} style={{ display: "flex", gap: 8, marginBottom: 8, fontSize: 13 }}>
          {r.anonymous ? <GhostAvatar size={20} /> : <UserAvatar name={r.author} size={20} />}
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 700, marginRight: 6 }}>
              {r.kind === "support" ? t("supportKind") : t("rebuttalKind")}
            </span>
            <span style={{ color: "#6b7280" }}>{r.anonymous ? t("anonLabel") : r.author}</span>
            <span style={{ color: "#9ca3af" }}> · {new Date(r.createdAt).toLocaleDateString(lang === "zh-CN" || lang === "zh-TW" ? "zh-CN" : "en-US")}</span>
            <p style={{ margin: "2px 0 0", lineHeight: 1.5 }}>{r.text}</p>
          </div>
        </div>
      ))}
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          style={{ background: "none", border: "none", color: "#2563eb", cursor: "pointer", fontSize: 13, padding: 0 }}
        >
          {list.length ? t("followupReply").replace("{n}", String(list.length)) : t("followupReplyEmpty")}
        </button>
      ) : (
        <div>
          <div style={{ fontSize: 13, marginBottom: 6, color: "#374151" }}>
            {t("supportHint")}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("followupPlaceholder")}
            rows={2}
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, resize: "vertical" }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button onClick={submit} style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
              {t("followupPost")}
            </button>
            <button onClick={() => setOpen(false)} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 13 }}>
              {t("cancelEdit")}
            </button>
          </div>
          {msg && <p style={{ fontSize: 13, margin: "6px 0 0", color: msgOk ? "#15803d" : "#dc2626" }}>{msg}</p>}
        </div>
      )}
    </div>
  );
}
