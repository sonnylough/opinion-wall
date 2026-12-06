// Opinion Wall — style tags under a leader.
// Users write a tag in their own language; the backend stores
// original_label + original_lang + labels JSONB. A tag lights up at
// 3 votes; the top 3 tags by votes earn a gold badge.
// Translation into all 18 UI languages needs a translation service
// key — until one is configured, tags are stored and shown in the
// original language only, and the UI says so. Nothing is invented.

"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";

export default function Tags({ leaderSlug }: { leaderSlug: string }) {
  const { t, tags, addTagTo, voteTagById, backendConfigured } = useApp();
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState("");
  const mine = tags.filter((tg) => tg.leaderSlug === leaderSlug);

  const submit = async () => {
    setMsg("");
    const err = await addTagTo(leaderSlug, value);
    if (err) { setMsg(err); return; }
    setValue("");
    setMsg("Tag added — it lights up at 3 votes.");
  };

  return (
    <section style={{ marginTop: 24 }}>
      <h3 style={{ margin: "0 0 8px", color: "#10233f" }}>Style tags</h3>
      {mine.length === 0 ? (
        <p style={{ color: "#9ca3af", fontSize: 13, margin: "0 0 8px" }}>
          No tags yet — add the first one in your own language.
        </p>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          {mine.map((tg) => (
            <button
              key={tg.id}
              onClick={async () => { const e = await voteTagById(tg.id); if (e) setMsg(e); }}
              title={tg.votedByMe ? "Tap to remove your vote" : "Tap to vote for this tag"}
              style={{
                padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontSize: 13,
                border: tg.gold ? "2px solid #d4af37" : "1px solid #d1d5db",
                background: tg.gold ? "#fef9c3" : tg.votedByMe ? "#e4f1fa" : "#fff",
                fontWeight: tg.gold ? 700 : 400,
              }}
            >
              {tg.gold ? "★ " : ""}{tg.label} · {tg.votes}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Add a tag in your language…"
          maxLength={40}
          style={{ flex: 1, minWidth: 0, padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 }}
        />
        <button
          onClick={submit}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 14 }}
        >
          {t("submit")}
        </button>
      </div>
      <p style={{ fontSize: 12, color: "#6b7280", margin: "6px 0 0" }}>
        Tags light up at 3 votes; the top 3 earn a gold badge. Tags are kept in the language they were written in until translation is connected.
      </p>
      {!backendConfigured && (
        <p style={{ fontSize: 12, color: "#9ca3af", margin: "4px 0 0" }}>
          Tags need the backend connection to save.
        </p>
      )}
      {msg && <p style={{ fontSize: 13, color: "#374151", margin: "6px 0 0" }}>{msg}</p>}
    </section>
  );
}
