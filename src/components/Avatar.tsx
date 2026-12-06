// Opinion Wall — avatar: NO user uploads, ever.
// Registered: 28px Morandi initial circle + green verified check.
// Anonymous: light-gray ghost icon + "Anonymous #device-tail".
// Leader photos: Wikimedia 250px thumb with initials fallback on error.

"use client";

import { useState } from "react";
import { toTraditional } from "@/lib/zh-tw";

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

// Real flag image (flagcdn PNG). Emoji flags render as "US"/"CN" letter
// pairs on Windows Chrome, so flags are always <img> here. Hides itself
// on load error instead of showing a broken image.
// `ring` adds the Muse detail-page treatment: 3px radius + a hairline
// outline around the flag.
export function FlagImg({ code, width = 20, height = 15, alt, ring }: { code: string; width?: number; height?: number; alt: string; ring?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = code ? `https://flagcdn.com/w${width <= 20 ? 40 : 80}/${code.toLowerCase()}.png` : "";
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      data-flag={code}
      width={width}
      height={height}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ width, height, objectFit: "cover", borderRadius: ring ? 3 : 2, display: "inline-block", verticalAlign: "middle", flexShrink: 0, boxShadow: ring ? "0 0 0 1px rgba(0,0,0,0.15)" : undefined }}
    />
  );
}

// Direct-URL flag image (same 24x40 box + ring as FlagImg). Used for
// subdivision flags flagcdn does not serve — e.g. the New York City flag
// from Wikimedia Commons. Hides itself on load error.
export function DirectFlagImg({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      width={40}
      height={24}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ width: 40, height: 24, objectFit: "cover", borderRadius: 3, display: "inline-block", verticalAlign: "middle", flexShrink: 0, boxShadow: "0 0 0 1px rgba(0,0,0,0.15)" }}
    />
  );
}

// Stage lighting (Muse version, Scheme 2, 2026-12-05 — the scheme Li
// chose: pure CSS hard-light, NOT AI relighting (Scheme 1) or WebGL
// (Scheme 3)). Two layers per lit state, exactly the DramaticPortrait
// design: a hard-light gradient + a radial halo/vignette. Only when
// totalVotes >= 3: share >= 65 → warm gold light from the top,
// share <= 35 → cold cyan light from the bottom, 36–64 → flat.
// 0.7s transition; homepage cards + detail avatars stay in sync.
export function lightingMode(posShare?: number, totalVotes?: number): "top" | "bottom" | "neutral" {
  const total = totalVotes ?? 0;
  const share = posShare ?? 50;
  if (total < 3) return "neutral";
  if (share >= 65) return "top";
  if (share <= 35) return "bottom";
  return "neutral";
}

function lightFilter(mode: "top" | "bottom" | "neutral"): string | undefined {
  if (mode === "top") return "contrast(1.15) brightness(1.05) saturate(1.1)";
  if (mode === "bottom") return "contrast(1.3) brightness(0.85) saturate(0.5)";
  return undefined;
}

function StageLight({ posShare, totalVotes }: { posShare?: number; totalVotes?: number }) {
  const mode = lightingMode(posShare, totalVotes);
  if (mode === "top") {
    return (
      <>
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            mixBlendMode: "hard-light", transition: "opacity 0.7s",
            background: "linear-gradient(to bottom, rgba(254, 240, 138, 0.9) 0%, rgba(251, 191, 36, 0.25) 55%, rgba(15, 23, 42, 0.45) 100%)",
          }}
        />
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            transition: "opacity 0.7s",
            background: "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(255, 255, 255, 0.65) 0%, transparent 70%)",
          }}
        />
      </>
    );
  }
  if (mode === "bottom") {
    return (
      <>
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            mixBlendMode: "hard-light", transition: "opacity 0.7s",
            background: "linear-gradient(to top, rgba(34, 211, 238, 0.85) 0%, rgba(15, 23, 42, 0.45) 55%, rgba(2, 6, 23, 0.95) 100%)",
          }}
        />
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            transition: "opacity 0.7s",
            background: "radial-gradient(circle at 50% 80%, transparent 30%, rgba(0, 0, 0, 0.78) 100%)",
          }}
        />
      </>
    );
  }
  return null;
}

export function LeaderPhoto({
  name, nameZh, lang, photoFile, grade, posShare, totalVotes, imgWidth = 250,
}: {
  name: string; nameZh: string; lang: string; photoFile?: string;
  grade?: string; posShare?: number; totalVotes?: number; imgWidth?: number;
}) {
  // Vertical portrait card photo (Muse v74 homepage / detail left
  // column): 3:4 portrait, full card width, Wikimedia thumb,
  // initials fallback on failure, grade badge ("?" when no live votes)
  // top-left overlapping the photo. The detail page passes imgWidth 960
  // (the Muse version's detail portrait); cards use the 250px thumb.
  const [failed, setFailed] = useState(false);
  const label = lang === "zh-TW" ? toTraditional(nameZh) : lang === "zh-CN" ? nameZh : name;
  const src = photoFile
    ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=${imgWidth}`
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
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: lightFilter(lightingMode(posShare, totalVotes)), transition: "filter 0.7s" }}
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
      <StageLight posShare={posShare} totalVotes={totalVotes} />
      {grade && (
        <span
          style={{
            position: "absolute", top: 6, left: 6, width: 22, height: 22, zIndex: 2,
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
  name, nameZh, lang, photoFile, size = 72, grade, posShare, totalVotes,
}: {
  name: string; nameZh: string; lang: string; photoFile?: string;
  size?: number; grade?: string; posShare?: number; totalVotes?: number;
}) {
  const [failed, setFailed] = useState(false);
  const label = lang === "zh-TW" ? toTraditional(nameZh) : lang === "zh-CN" ? nameZh : name;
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
          style={{ width: size, height: size, objectFit: "cover", borderRadius: 8, display: "block", filter: lightFilter(lightingMode(posShare, totalVotes)), transition: "filter 0.7s" }}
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
      <StageLight posShare={posShare} totalVotes={totalVotes} />
      {grade && (
        <span
          style={{
            position: "absolute", top: -6, left: -6, width: 22, height: 22, zIndex: 2,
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
