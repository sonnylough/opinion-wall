// Opinion Wall — follow-ups under a reason.
// Two kinds, both open: Support (same side) and Rebuttal / challenge
// (other side). Follow-ups never count toward PROS% / CONS%.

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
  const { rebuttals, addRebuttalTo, lang } = useApp();
  const [kind, setKind] = useState<"support" | "rebuttal">("support");
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const list = rebuttals.filter((r) => r.reasonId === reasonId);

  const submit = async () => {
    setMsg("");
    const err = await addRebuttalTo(reasonId, kind, text);
    if (err) { setMsg(err); return; }
    setText("");
    setMsg("Follow-up posted.");
  };

  return (
    <div style={{ marginTop: 10, borderTop: "1px dashed #e5e7eb", paddingTop: 8 }}>
      {list.map((r) => (
        <div key={r.id} style={{ display: "flex", gap: 8, marginBottom: 8, fontSize: 13 }}>
          {r.anonymous ? <GhostAvatar size={20} /> : <UserAvatar name={r.author} size={20} />}
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 700, marginRight: 6 }}>
              {r.kind === "support" ? "▲ Support" : "◆ Rebuttal"}
            </span>
            <span style={{ color: "#6b7280" }}>{r.anonymous ? "Anonymous" : r.author}</span>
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
          💬 {list.length ? `Reply (${list.length})` : "Reply — support or rebut"}
        </button>
      ) : (
        <div>
          <div style={{ display: "flex", gap: 12, fontSize: 13, marginBottom: 6 }}>
            <label style={{ cursor: "pointer" }}>
              <input type="radio" checked={kind === "support"} onChange={() => setKind("support")} /> ▲ Support{parentStance === "positive" ? " (agree)" : " (agree)"}
            </label>
            <label style={{ cursor: "pointer" }}>
              <input type="radio" checked={kind === "rebuttal"} onChange={() => setKind("rebuttal")} /> ◆ Rebuttal (challenge)
            </label>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write your follow-up… (3–500 characters)"
            rows={2}
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, resize: "vertical" }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button onClick={submit} style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
              Post follow-up
            </button>
            <button onClick={() => setOpen(false)} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 13 }}>
              Cancel
            </button>
          </div>
          {msg && <p style={{ fontSize: 13, margin: "6px 0 0", color: msg.includes("posted") ? "#15803d" : "#dc2626" }}>{msg}</p>}
        </div>
      )}
    </div>
  );
}
