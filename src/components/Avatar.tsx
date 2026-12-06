// Opinion Wall — avatar: NO user uploads, ever.
// Registered: 28px Morandi initial circle + green verified check.
// Anonymous: light-gray ghost icon + "Anonymous #device-tail".
// Leader photos: Wikimedia 250px thumb with initials fallback on error.

"use client";

import { useState } from "react";

const MORANDI = ["#b5a6a0", "#a3b18a", "#8e9aaf", "#c9ada7", "#9c89b8", "#7d9b76", "#b08968", "#6d8ea0"];

export function colorFor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return MORANDI[h % MORANDI.length];
}

export function initialOf(name: string, lang: string): string {
  const first = (name || "?").trim().charAt(0);
  return first || "?";
}

export function UserAvatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span style={{ position: "relative", display: "inline-block", width: size, height: size }}>
      <span
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          width: size, height: size, borderRadius: "50%",
          background: colorFor(name), color: "#fff",
          fontWeight: 700, fontSize: Math.round(size * 0.45),
        }}
      >
        {initialOf(name, "en")}
      </span>
      <span
        style={{
          position: "absolute", right: -2, bottom: -2, width: Math.round(size * 0.45),
          height: Math.round(size * 0.45), borderRadius: "50%", background: "#22c55e",
          color: "#fff", fontSize: Math.round(size * 0.32), display: "flex",
          alignItems: "center", justifyContent: "center", border: "2px solid #fff",
        }}
        title="Verified account"
      >
        ✓
      </span>
    </span>
  );
}

export function GhostAvatar({ size = 28 }: { size?: number }) {
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: size, height: size, borderRadius: "50%", background: "#e5e7eb",
        color: "#9ca3af", fontSize: Math.round(size * 0.55),
      }}
      title="Anonymous"
    >
      👻
    </span>
  );
}

export function LeaderPhoto({
  name, nameZh, lang, photoFile, grade,
}: {
  name: string; nameZh: string; lang: string; photoFile?: string;
  grade?: string;
}) {
  // Vertical portrait card photo (Muse v74 homepage / detail left
  // column): 3:4 portrait, full card width, Wikimedia 250px thumb,
  // initials fallback on failure, grade badge ("?" when no live votes)
  // top-left overlapping the photo.
  const [failed, setFailed] = useState(false);
  const label = lang === "zh-CN" || lang === "zh-TW" ? nameZh : name;
  const src = photoFile
    ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=250`
    : undefined;
  const gradeColor: Record<string, string> = { S: "#d4af37", A: "#c0c0c0", B: "#cd7f32", C: "#9ca3af", "?": "#9ca3af" };
  return (
    <span style={{ position: "relative", display: "block", width: "100%", aspectRatio: "3 / 4", borderRadius: 8, overflow: "hidden", background: "#e5e7eb" }}>
      {src && !failed ? (
        <img
          src={src}
          alt={label}
          loading="lazy"
          onError={() => setFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        <span
          style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            width: "100%", height: "100%",
            background: colorFor(name), color: "#fff",
            fontWeight: 700, fontSize: 40,
          }}
        >
          {initialOf(label, lang)}
        </span>
      )}
      {grade && (
        <span
          style={{
            position: "absolute", top: 6, left: 6, width: 22, height: 22,
            borderRadius: "50%", background: gradeColor[grade] || "#9ca3af",
            color: "#fff", fontSize: 11, fontWeight: 800,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "2px solid #fff",
          }}
        >
          {grade}
        </span>
      )}
    </span>
  );
}

export function LeaderAvatar({
  name, nameZh, lang, photoFile, size = 72, grade,
}: {
  name: string; nameZh: string; lang: string; photoFile?: string;
  size?: number; grade?: string;
}) {
  const [failed, setFailed] = useState(false);
  const label = lang === "zh-CN" || lang === "zh-TW" ? nameZh : name;
  const src = photoFile
    ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=250`
    : undefined;
  const gradeColor: Record<string, string> = { S: "#d4af37", A: "#c0c0c0", B: "#cd7f32", C: "#9ca3af" };
  return (
    <span style={{ position: "relative", display: "inline-block", width: size, height: size }}>
      {src && !failed ? (
        <img
          src={src}
          alt={label}
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
          style={{ width: size, height: size, objectFit: "cover", borderRadius: 8, display: "block" }}
        />
      ) : (
        <span
          style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            width: size, height: size, borderRadius: 8,
            background: colorFor(name), color: "#fff",
            fontWeight: 700, fontSize: Math.round(size * 0.4),
          }}
        >
          {initialOf(label, lang)}
        </span>
      )}
      {grade && (
        <span
          style={{
            position: "absolute", top: -6, left: -6, width: 22, height: 22,
            borderRadius: "50%", background: gradeColor[grade] || "#9ca3af",
            color: "#fff", fontSize: 11, fontWeight: 800,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "2px solid #fff",
          }}
        >
          {grade}
        </span>
      )}
    </span>
  );
}
