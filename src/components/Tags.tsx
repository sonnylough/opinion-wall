// Opinion Wall — style tags under a leader.
// Users write a tag in their own language; the backend stores
// original_label + original_lang + labels JSONB. A tag lights up at
// 3 votes; the top 3 tags by votes earn a gold badge.
// Translation into all 36 UI languages needs a translation service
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
    <section>
      <h3 style={{ margin: "0 0 8px", color: "#10233f" }}>{t("styleTags")}</h3>
      <p style={{ color: "#6b7280", fontSize: 13, lineHeight: 1.55, margin: "0 0 10px" }}>
        {t("tagsHint")}
      </p>
      {mine.length === 0 ? (
        <p style={{ color: "#9ca3af", fontSize: 13, margin: "0 0 8px" }}>
          {t("noTagsYet")}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
          {mine.map((tg) => {
            const lit = tg.gold;
            const chip = lit ? t("tagLit") : t("tagNotLit").replace("{n}", String(tg.votes));
            return (
              <div key={tg.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span
                  style={{
                    padding: "6px 12px", borderRadius: 999, fontSize: 13,
                    border: lit ? "2px solid #d4af37" : "1px solid #d1d5db",
                    background: lit ? "#fef9c3" : "#fff",
                    fontWeight: lit ? 700 : 400,
                  }}
                >
                  {lit ? "★ " : ""}🏷 {tg.label}
                </span>
                <span style={{ fontSize: 12, color: lit ? "#a16207" : "#6b7280" }}>{chip}</span>
                <button
                  onClick={async () => { const e = await voteTagById(tg.id); if (e) setMsg(e); }}
                  style={{
                    padding: "4px 12px", borderRadius: 999, cursor: "pointer", fontSize: 12, fontWeight: 600,
                    border: "1px solid #d1d5db", background: tg.votedByMe ? "#e4f1fa" : "#fff", color: "#374151",
                  }}
                >
                  {tg.votedByMe ? t("tagVoted") : t("tagVote")}
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ borderTop: "1px solid #e5e7eb", marginTop: 12, paddingTop: 12 }}>
        <h4 style={{ margin: "0 0 8px", fontSize: 14, color: "#10233f" }}>{t("proposeTag")}</h4>
        <label htmlFor="tag-input" style={{ fontSize: 13, fontWeight: 600 }}>{t("tagLabel")}</label>
        <input
          id="tag-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("addTagPlaceholder")}
          maxLength={40}
          style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, marginTop: 4 }}
        />
        <p style={{ fontSize: 12, color: "#6b7280", margin: "6px 0 10px" }}>
          {t("tagNote")}
        </p>
        <button
          onClick={submit}
          style={{ padding: "8px 20px", borderRadius: 999, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
        >
          {t("proposeTagBtn")}
        </button>
      </div>
      {!backendConfigured && (
        <p style={{ fontSize: 12, color: "#9ca3af", margin: "8px 0 0" }}>
          Tags need the backend connection to save.
        </p>
      )}
      {msg && <p style={{ fontSize: 13, color: "#374151", margin: "6px 0 0" }}>{msg}</p>}
    </section>
  );
}
