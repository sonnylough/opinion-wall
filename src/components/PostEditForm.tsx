import { useState } from "react";
import { useApp } from "@/lib/store";
import { detectSourceType } from "./PostComposer";

/**
 * Inline edit form for your own post (Li, 2026-12-06): the reason text
 * and the source link can change; the stance cannot (it is the vote).
 * Shared by the detail-page post cards and the profile "My posts" list.
 * The source type re-detects automatically from the pasted link, as in
 * the composer. onSave receives the trimmed text, the source URL and the
 * detected source type; the parent runs the edit RPC and reports errors.
 */
export default function PostEditForm({
  initialText,
  initialSourceUrl,
  busy,
  error,
  onSave,
  onCancel,
}: {
  initialText: string;
  initialSourceUrl?: string;
  busy: boolean;
  error: string;
  onSave: (text: string, sourceUrl: string, sourceType: string) => void;
  onCancel: () => void;
}) {
  const { t } = useApp();
  const [text, setText] = useState(initialText);
  const [sourceUrl, setSourceUrl] = useState(initialSourceUrl || "");
  const [sourceType, setSourceType] = useState(detectSourceType(initialSourceUrl || ""));
  const tooShort = text.trim().length < 10;
  return (
    <div style={{ marginTop: 8 }}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        disabled={busy}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, lineHeight: 1.5 }}
      />
      <input
        value={sourceUrl}
        onChange={(e) => { setSourceUrl(e.target.value); setSourceType(detectSourceType(e.target.value)); }}
        placeholder="https://... (source link, optional)"
        disabled={busy}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, marginTop: 8 }}
      />
      {sourceType && (
        <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>
          {sourceType === "court" ? t("sourceTypeCourt") : t("sourceTypeOfficialMedia")}
        </p>
      )}
      {error && (
        <p style={{ fontSize: 13, color: "#dc2626", margin: "8px 0 0" }}>{error}</p>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button
          type="button"
          disabled={busy || tooShort}
          onClick={() => onSave(text.trim(), sourceUrl.trim(), sourceType)}
          style={{ padding: "8px 18px", borderRadius: 8, border: "none", background: busy || tooShort ? "#9ca3af" : "#111827", color: "#fff", fontSize: 14, fontWeight: 700, cursor: busy || tooShort ? "not-allowed" : "pointer" }}
        >
          {t("saveEdit")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          style={{ padding: "8px 18px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: 14, fontWeight: 600, cursor: busy ? "not-allowed" : "pointer" }}
        >
          {t("cancelEdit")}
        </button>
      </div>
    </div>
  );
}
