// Opinion Wall — avatar: NO user uploads, ever.
// Registered: 28px Morandi initial circle + green verified check.
// Anonymous: light-gray ghost icon + "Anonymous".
// Leader photos: Wikimedia 250px thumb with initials fallback on error.

"use client";

import { useState, useEffect, useRef } from "react";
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
// chose: pure CSS, NOT AI relighting (Scheme 1) or WebGL (Scheme 3)).
// CONTINUOUS, no fixed thresholds (Li, 2026-12-06: do not make it
// rigid, activating only at a fixed value). The positive share (0–100)
// drives a smooth lean: lean = (share − 50) / 50, in [−1, +1].
// gold = max(0, lean) — the higher the share, the stronger the golden
// celebration: a bright warm wash from the top plus golden confetti
// sparkles (Li, 2026-12-07 01:34 — reference image: Trump portrait
// glowing gold with scattered gold/red/white confetti; "照片正面的结果
// 应该是这样的"). This REPLACES the old faint shimmer ("泛着金光, 不要
// 太明显", 2026-12-06 19:22) — the positive side is now bold, not subtle.
// cyan = max(0, −lean) — the lower the share, the stronger the cold
// cyan underlight (strong and dramatic, the reference image's effect).
// At full negative (Li, 2026-12-06 21:55: "光的范围还要扩大, 一直照到
// 他脸上, 然后上面变暗") the cyan cone GROWS with the cyan strength —
// wider, taller, its centre rising so the light washes the whole face —
// and a top-dark shade fades in above it. Geometry interpolates
// continuously with cyan (no thresholds): at cyan 0 the cone is the
// narrow 65%×42% @ 105% chin light; at cyan 1 it is 100%×85% @ 70%,
// covering the face, with the top darkened to ~0.7 for a horror
// atmosphere (Li, 2026-12-06 21:56: "营造出恐怖的氛围").
// (v2/v2.1 tried a low concentrated underlight + eye band instead;
// Li 2026-12-06 22:17 judged this v1 wash "明显更好" — reverted.)
// A soft white default spotlight is always on, so every portrait is lit
// and the homepage stays dramatic; the gold/cyan tints fade in smoothly
// on top of it. 0 votes → share 50 → neutral white only. 0.7s
// transition; homepage cards + detail avatars stay in sync.

// Lean of the crowd verdict, −1 (all negative) to +1 (all positive).
// 0 votes counts as neutral (50).
function lightLean(posShare?: number, totalVotes?: number): number {
  if ((totalVotes ?? 0) < 1) return 0;
  return Math.min(1, Math.max(-1, ((posShare ?? 50) - 50) / 50));
}

function lightFilterFor(posShare?: number, totalVotes?: number): string | undefined {
  const lean = lightLean(posShare, totalVotes);
  if (lean > 0) {
    // Gold is a halo now (Li, 2026-12-10 14:21), not an overall
    // brightening — the photo itself stays natural above 50% and the
    // StageLight halo carries the gold.
    return undefined;
  }
  if (lean < 0) {
    const c = -lean;
    // Horror underlight at full negative (Li, 2026-12-06 21:56: "营造出
    // 恐怖的氛围"): harsher contrast, darker and colder than the old
    // 1.3 / 0.85 / 0.5 — the face goes pale, hard and ghostly.
    return `contrast(${(1 + 0.45 * c).toFixed(2)}) brightness(${(1 - 0.22 * c).toFixed(2)}) saturate(${(1 - 0.65 * c).toFixed(2)})`;
  }
  return undefined;
}

// Underlight photos (Li, 2026-12-07): a dedicated bottom-lit photo per
// leader, cross-faded UNDER the normal portrait as the share leans
// negative — "越负面底层的底光照片就越明显", continuous, no thresholds.
// Same face, same angle, same crop as the normal portrait; only the
// light differs. The normal layer is the local 1200×1600 JPEG (not the
// Commons thumb) so the two layers align pixel-for-pixel. When a leader
// has no underlight photo, the CSS cyan underlight in StageLight is
// used instead — nothing changes for anyone else.
const UNDERLIGHT: Record<string, { normal: string; under: string }> = {
  "elizabeth-warren": {
    normal: "/underlight/elizabeth-warren.jpg",
    under: "/underlight/elizabeth-warren-under.jpg",
  },
  "bernie-sanders": {
    normal: "/underlight/bernie-sanders.jpg",
    under: "/underlight/bernie-sanders-under.jpg",
  },
  "ilhan-omar": {
    normal: "/underlight/ilhan-omar.jpg",
    under: "/underlight/ilhan-omar-under.jpg",
  },
};

// Golden confetti particles (Li, 2026-12-07 reference image): scattered
// gold/red/white sparkles over a positive portrait. Fixed layout so the
// pattern is stable across renders; x/y in % of the portrait, s = dot
// diameter in % of portrait width, o = dot opacity. The whole layer's
// opacity is the gold lean (see StageLight), so confetti fades in
// continuously as the share leans positive — no thresholds.
const CONFETTI: { x: number; y: number; s: number; color: string; o: number }[] = [
  { x: 6, y: 8, s: 1.6, color: "#fbbf24", o: 0.95 },
  { x: 14, y: 22, s: 1.1, color: "#ffffff", o: 0.8 },
  { x: 22, y: 5, s: 1.3, color: "#f59e0b", o: 0.9 },
  { x: 30, y: 16, s: 0.9, color: "#ef4444", o: 0.85 },
  { x: 38, y: 7, s: 1.5, color: "#fde68a", o: 0.95 },
  { x: 47, y: 13, s: 1.0, color: "#fbbf24", o: 0.85 },
  { x: 55, y: 4, s: 1.4, color: "#ffffff", o: 0.9 },
  { x: 63, y: 18, s: 1.0, color: "#f97316", o: 0.85 },
  { x: 71, y: 8, s: 1.7, color: "#fbbf24", o: 0.95 },
  { x: 79, y: 24, s: 1.1, color: "#fde68a", o: 0.8 },
  { x: 88, y: 10, s: 1.3, color: "#ef4444", o: 0.85 },
  { x: 93, y: 30, s: 1.0, color: "#ffffff", o: 0.75 },
  { x: 10, y: 42, s: 1.2, color: "#f59e0b", o: 0.85 },
  { x: 18, y: 58, s: 0.9, color: "#ffffff", o: 0.7 },
  { x: 26, y: 36, s: 1.4, color: "#fbbf24", o: 0.9 },
  { x: 34, y: 52, s: 1.0, color: "#fde68a", o: 0.8 },
  { x: 44, y: 44, s: 1.2, color: "#ef4444", o: 0.8 },
  { x: 52, y: 62, s: 0.9, color: "#ffffff", o: 0.7 },
  { x: 60, y: 38, s: 1.5, color: "#fbbf24", o: 0.9 },
  { x: 68, y: 55, s: 1.0, color: "#f97316", o: 0.8 },
  { x: 76, y: 46, s: 1.2, color: "#fde68a", o: 0.85 },
  { x: 84, y: 60, s: 1.0, color: "#ffffff", o: 0.7 },
  { x: 91, y: 48, s: 1.4, color: "#fbbf24", o: 0.9 },
  { x: 8, y: 74, s: 1.0, color: "#ffffff", o: 0.65 },
  { x: 24, y: 82, s: 1.3, color: "#f59e0b", o: 0.85 },
  { x: 42, y: 76, s: 0.9, color: "#fde68a", o: 0.75 },
  { x: 58, y: 86, s: 1.2, color: "#fbbf24", o: 0.85 },
  { x: 74, y: 78, s: 1.0, color: "#ef4444", o: 0.75 },
  { x: 88, y: 84, s: 1.3, color: "#ffffff", o: 0.7 },
  { x: 95, y: 68, s: 1.0, color: "#fbbf24", o: 0.8 },
];

function StageLight({ posShare, totalVotes, hideCyan }: { posShare?: number; totalVotes?: number; hideCyan?: boolean }) {
  const lean = lightLean(posShare, totalVotes);
  const gold = Math.max(0, lean);
  const cyan = Math.max(0, -lean);
  // Gold halo (Li, 2026-12-10 14:21): a radial glow from behind/above
  // the head — NOT an overall brightening. Grows bigger and brighter
  // as the share approaches 100%, so an S grade is recognizable at a
  // glance. Center sits above the face (15% from the top); the ellipse
  // and the core/mid alphas all scale with the positive lean.
  const hw = (40 + 55 * gold).toFixed(0);
  const hh = (30 + 40 * gold).toFixed(0);
  const hc = (0.2 + 0.6 * gold).toFixed(2);
  const hm = (0.08 + 0.3 * gold).toFixed(2);
  // Cyan cone: strong and dramatic; opacity grows as the share drops.
  const cc = (0.3 + 0.6 * cyan).toFixed(2);
  const cm = (0.1 + 0.25 * cyan).toFixed(2);
  // Cyan cone geometry grows with the negative lean (Li, 2026-12-06):
  // narrow chin light at cyan 0 → wide face-covering wash at cyan 1.
  const cw = (65 + 35 * cyan).toFixed(0);
  const ch = (42 + 43 * cyan).toFixed(0);
  const cy = (105 - 35 * cyan).toFixed(0);
  // Top-dark shade: fades in with the cyan strength, darkening the top
  // of the portrait while the underlight climbs the face. At full
  // negative it reaches 0.7 — the top goes properly dark for the
  // horror atmosphere (Li, 2026-12-06 21:56).
  const td = (0.7 * cyan).toFixed(2);
  return (
    <>
      {/* White default spotlight — always on. */}
      <span
        aria-hidden
        style={{
          position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
          mixBlendMode: "screen", transition: "opacity 0.7s",
          background: "radial-gradient(ellipse 65% 42% at 50% -5%, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0.12) 45%, transparent 75%)",
        }}
      />
      {/* Gold halo — radial glow from behind/above the head, fades in
          as the share leans positive. Grows bigger and brighter toward
          100% (Li, 2026-12-10 14:21). */}
      {gold > 0 && (
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            mixBlendMode: "screen", transition: "opacity 0.7s",
            background: `radial-gradient(ellipse ${hw}% ${hh}% at 50% 15%, rgba(255, 214, 100, ${hc}) 0%, rgba(255, 190, 60, ${hm}) 40%, transparent 70%)`,
          }}
        />
      )}
      {/* Golden confetti — scattered gold/red/white sparkles, like the
          2026-12-07 reference image. Fixed positions (stable across
          renders), whole layer fades in with the positive lean. */}
      {gold > 0 && (
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            transition: "opacity 0.7s", opacity: gold,
          }}
        >
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              style={{
                position: "absolute", left: `${c.x}%`, top: `${c.y}%`,
                width: `${c.s}%`, aspectRatio: "1", borderRadius: "50%",
                background: c.color, opacity: c.o,
                boxShadow: `0 0 ${Math.max(2, c.s * 1.2)}px ${c.color}`,
              }}
            />
          ))}
        </span>
      )}
      {/* Cyan bottom cone — fades in as the share leans negative, and
          grows to cover the face as the negative lean deepens.
          Skipped when a real underlight photo exists: the photo
          replaces the CSS cone (Li, 2026-12-07). */}
      {cyan > 0 && !hideCyan && (
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            mixBlendMode: "screen", transition: "opacity 0.7s",
            background: `radial-gradient(ellipse ${cw}% ${ch}% at 50% ${cy}%, rgba(165, 243, 252, ${cc}) 0%, rgba(34, 211, 238, ${cm}) 45%, transparent 75%)`,
          }}
        />
      )}
      {/* Top-dark shade — darkens the top of the portrait as the cyan
          underlight climbs the face (full negative only). Also skipped
          when a real underlight photo exists. */}
      {cyan > 0 && !hideCyan && (
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
            transition: "opacity 0.7s",
            background: `linear-gradient(to bottom, rgba(8, 12, 28, ${td}) 0%, transparent 55%)`,
          }}
        />
      )}
      {/* Vignette — darkens the edges so the light stands out. */}
      <span
        aria-hidden
        style={{
          position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
          transition: "opacity 0.7s",
          background: "radial-gradient(circle at 50% 50%, transparent 55%, rgba(15, 23, 42, 0.25) 100%)",
        }}
      />
    </>
  );
}

// Grade badge colors (Li, 2026-12-08): S gold, A+ silver, A copper —
// all three bold, S also bigger; the rest are single flat colors:
// B dark green, C light green, D gray, E light red, F dark red.
export const GRADE_COLOR: Record<string, string> = {
  S: "#d4af37", "A+": "#c0c0c0", A: "#cd7f32",
  B: "#15803d", C: "#22c55e", D: "#9ca3af",
  E: "#f87171", F: "#dc2626", "?": "#9ca3af",
};
export function gradeBadgeSize(grade?: string): { size: number; fontSize: number; fontWeight: number } {
  if (grade === "S") return { size: 26, fontSize: 14, fontWeight: 800 };
  if (grade === "A+" || grade === "A") return { size: 22, fontSize: 11, fontWeight: 800 };
  return { size: 22, fontSize: 11, fontWeight: 600 };
}

export function LeaderPhoto({
  name, nameZh, lang, photoFile, grade, posShare, totalVotes, imgWidth = 250,
  contributeTip, onContribute, slug, underlightUrl, hideRating,
}: {
  name: string; nameZh: string; lang: string; photoFile?: string;
  grade?: string; posShare?: number; totalVotes?: number; imgWidth?: number;
  contributeTip?: string; onContribute?: () => void; slug?: string;
  /** Owner-uploaded underlight URL from the leaders row (migration 0015).
      When set, it is the under layer and the normal portrait is the top
      layer — same cross-fade as the static pairs, no code change needed
      to add a new leader. */
  underlightUrl?: string | null;
  /** Taiwan election blackout (Li, 2026-12-09): when true, hide the
      grade badge and neutralize the stage lighting (no positive/negative
      lean), so the photo reveals no aggregated rating. */
  hideRating?: boolean;
}) {
  // Effective rating values: during a blackout the photo is neutral
  // (50% share, 0 votes => lean 0, no gold/cyan tint).
  const effPosShare = hideRating ? 50 : posShare;
  const effTotalVotes = hideRating ? 0 : totalVotes;
  // Vertical portrait card photo (Muse v74 homepage / detail left
  // column): 3:4 portrait, full card width, Wikimedia thumb,
  // initials fallback on failure, grade badge ("?" when no live votes)
  // top-left overlapping the photo. The detail page passes imgWidth 960
  // (the Muse version's detail portrait); cards use the 250px thumb.
  //
  // Portrait reliability (Li, 2026-12-08 — a friend on iPad Safari saw
  // portraits sometimes fail to load): Wikimedia thumbor rate-limits
  // thumbnail requests (HTTP 429, common on shared/mobile IPs — 11 of
  // 20 sampled requests 429'd), and the old code gave up on the first
  // error with no retry, so one 429 meant initials until refresh.
  // Three fixes here:
  //  1. Retry once, 1s after the first error (transient 429s usually
  //     clear); only then fall back to initials.
  //  2. Reset the failure state whenever the photo source changes
  //     (the DB photo loads async after the static filename, so a
  //     failure of the first URL must not poison the second).
  //  3. The initials are always rendered as the base layer behind the
  //     photo, so the card never shows a blank gray box while loading
  //     or a broken image on failure.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [underFailed, setUnderFailed] = useState(false);
  // True once the underlight base photo has loaded. The normal portrait
  // only starts fading (opacity = posShare / 50 below the 50%
  // baseline) after this, so the letter can never show through
  // during load either.
  const [underLoaded, setUnderLoaded] = useState(false);
  // True once the normal portrait has loaded (no-pair path). The solid
  // dark base under it renders only after this, so the initials still
  // serve as the loading/failure placeholder.
  const [photoLoaded, setPhotoLoaded] = useState(false);
  // Refs to the photo elements. The page is SSG: the portrait <img> is
  // in the static HTML and can finish loading BEFORE React hydrates, so
  // the onLoad handler never fires and the loaded state would stick
  // false (opacity stuck at 1, no darkening — seen on Merz 2026-12-10).
  // The reset effect below checks el.complete as a fallback.
  const underImgRef = useRef<HTMLImageElement | null>(null);
  const normalImgRef = useRef<HTMLImageElement | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const label = lang === "zh-TW" ? toTraditional(nameZh) : lang === "zh-CN" ? nameZh : name;
  // Underlight pair (Li, 2026-12-07): the bottom-lit photo sits under
  // the normal portrait. Base logic (Li, 2026-12-10): the underlight
  // PADS the bottom at full opacity — it is the base layer, so the
  // initials letter behind can NEVER show through. The normal portrait
  // on top fades below the 50% baseline on a square-root curve
  // (opacity = sqrt(posShare / 50): E grade, 20% positive => ~63%
  // opacity — Li, 2026-12-10 14:21; 50% and above the normal photo
  // stays fully opaque and the gold halo grows instead, and below 50%
  // a cold blue-cyan wash tints the photo). Without a
  // pair, a solid dark base is rendered under the normal portrait
  // instead, so the letter can never show through there either. The
  // old code faded the underlight in at `cyan` opacity instead, which
  // let the letter through: alpha compositing is multiplicative, not
  // additive, so at a D grade (cyan ~0.33) the two layers together
  // were only ~78% opaque and ~22% of the letter showed through the
  // portrait.
  // Pair source (Li, 2026-12-07): the owner-uploaded URL from the
  // leaders row wins when set (it is the owner's latest choice, from
  // the /admin Underlight tab); otherwise the static map (Warren,
  // Sanders, Omar — shipped as files). Without a normal portrait there
  // is nothing to cross-fade from, so an underlight alone never renders.
  // Right-sizing (Li, 2026-12-08 — portraits must load fast, right-size
  // per context): Wikimedia thumbnails are requested through
  // Special:FilePath. The detail portrait shows ~300px wide (100vw on
  // narrow screens) but was always fetched at 960px (~208KB); offer
  // 480/640/960 via srcset so the browser downloads only what the
  // display needs — 480px (~58KB) on a 1x screen, 640px on a 2x screen.
  // Homepage cards show ~150px, so the single 250px thumb (~17KB) is
  // already right-sized there and stays as-is. Supabase Storage URLs
  // (4 leaders) cannot be resized server-side — the render/image
  // endpoint returns 403 FeatureNotEnabled on the free plan — so they
  // keep a single full-size src.
  const wikiBase = photoFile && !photoFile.startsWith("http")
    ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}`
    : undefined;
  const src = wikiBase
    ? `${wikiBase}?width=${imgWidth}`
    : photoFile; // Supabase Storage URL, or undefined when no photo
  const srcSet = wikiBase && imgWidth >= 960
    ? `${wikiBase}?width=480 480w, ${wikiBase}?width=640 640w, ${wikiBase}?width=960 960w`
    : undefined;
  const sizes = wikiBase && imgWidth >= 960 ? "(max-width: 640px) 100vw, 300px" : undefined;
  // The detail portrait is above the fold (LCP): load it eagerly.
  // Homepage cards stay lazy (20 per page, below the fold).
  const eager = imgWidth >= 960;
  const pair = slug
    ? (underlightUrl && src ? { normal: src, under: underlightUrl } : undefined) ?? UNDERLIGHT[slug]
    : undefined;
  // A failed underlight drops the pair (plain photo + CSS underlight
  // instead) rather than blanking the portrait at a negative share.
  const effectivePair = pair && !underFailed ? pair : undefined;
  // No votes => fully opaque, neutral. A 0 share with 0 votes is "no
  // rating", not "all negative" — but shareFromVotes returns 0 (not
  // null) for 0 votes, so gate on the vote COUNT, not on posShare
  // being null. (Li, 2026-12-10 18:23: no-vote cards showed only the
  // teal base with no face — the 0 share was read as 0% positive.)
  const noVotes = (effTotalVotes ?? 0) < 1;
  // Normal-layer opacity (Li, 2026-12-10 14:15, curve 14:21): 50%
  // positive is the baseline for a normal display — opacity 100% at
  // 50% and above. Below 50 it fades on a SQUARE-ROOT curve
  // (opacity = sqrt(posShare / 50)), not linear: dark tones spread
  // more evenly and the transition near 50 is smooth, with no ledge
  // (14:21: "别用线性，用平滑曲线"). E grade (20% positive) =>
  // ~63% opacity. Above 50 the normal photo stays fully opaque and
  // the gold halo grows instead. No votes yet => fully opaque;
  // Taiwan blackout => fully opaque (neutral, reveals no rating).
  // FLOOR (Li, 2026-12-10 18:23: "负面的效果不应该是完全看不到"):
  // the fade never goes below 30% — even at 0% positive (F grade)
  // the face stays visible, dim and ghostly, never gone. The floor
  // is applied in the no-pair render below (the pair path has the
  // underlight photo underneath, so the face is visible there
  // without a floor).
  const normalOpacity = hideRating || noVotes || effPosShare == null ? 1 : Math.min(1, Math.sqrt(Math.max(0, effPosShare) / 50));
  // Cold wash strength (Li, 2026-12-10 14:21): 0 at 50% and above,
  // 1 at 0% positive. Below 50% the photo darkens AND shifts
  // blue-cyan, echoing the underlight's cold light; above 50% it goes
  // warm gold instead, so the 50% boundary is visually real.
  // No votes => no wash (neutral).
  const coldWash = noVotes || effPosShare == null ? 0 : Math.min(1, Math.max(0, (50 - effPosShare) / 50));
  const bs = gradeBadgeSize(grade);
  useEffect(() => {
    setFailed(false);
    setAttempt(0);
    setUnderFailed(false);
    setUnderLoaded(false);
    setPhotoLoaded(false);
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
    // Hydration fallback (Li, 2026-12-10 — Merz stayed bright): if the
    // photo already finished loading before React hydrated, onLoad never
    // fires, so check el.complete here. Runs after commit, so the refs
    // already point at the current elements.
    if (underImgRef.current?.complete && underImgRef.current.naturalWidth > 0) setUnderLoaded(true);
    if (normalImgRef.current?.complete && normalImgRef.current.naturalWidth > 0) setPhotoLoaded(true);
    return () => { if (retryTimer.current) clearTimeout(retryTimer.current); };
  }, [src, effectivePair?.under]);
  const handlePhotoError = () => {
    if (attempt === 0) {
      retryTimer.current = setTimeout(() => setAttempt(1), 1000);
    } else {
      setFailed(true);
    }
  };
  return (
    <span style={{ position: "relative", display: "block", width: "100%", aspectRatio: "3 / 4", borderRadius: 8, overflow: "hidden", background: "#e5e7eb" }}>
      {/* Initials base layer — always rendered behind the photo, so the
          card shows the initial (never a blank gray box) while the
          photo loads, and keeps it if the photo ultimately fails. */}
      <span
        aria-hidden
        style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: colorFor(name), color: "#fff",
          fontWeight: 700, fontSize: 40,
        }}
      >
        {initialOf(label, lang)}
      </span>
      {effectivePair && !failed ? (
        <>
          {/* Underlight photo (bottom layer, Li 2026-12-10: it PADS
              the bottom at FULL opacity — it is the base, so the
              initials letter behind can never show through. A failed
              underlight drops the pair (see effectivePair) instead of
              blanking. */}
          <img
            ref={underImgRef}
            src={effectivePair.under}
            alt=""
            aria-hidden
            loading="lazy"
            decoding="async"
            onError={() => setUnderFailed(true)}
            onLoad={() => setUnderLoaded(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: 1 }}
          />
          {/* Normal portrait (top layer). Fades on the square-root
              curve below 50% — but only once the underlight base has
              loaded; until then it stays fully opaque so the letter
              can never show through during load. key={attempt}
              remounts the img for the one retry after a transient
              error. */}
          <img
            key={attempt}
            ref={normalImgRef}
            src={effectivePair.normal}
            srcSet={srcSet}
            sizes={sizes}
            alt={label}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            onError={handlePhotoError}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block", filter: lightFilterFor(effPosShare, effTotalVotes), opacity: underLoaded ? normalOpacity : 1, transition: "filter 0.7s, opacity 0.7s" }}
          />
        </>
      ) : src && !failed ? (
        <>
          {/* TEMPORARY F-like teal base (Li, 2026-12-10 16:53): until
              underlight photos are uploaded, leaders WITHOUT a pair
              get a dark-teal base close to the F-grade look (bottom-
              centre glow, #176b7c -> #0a3641 -> #04141b) instead of
              the plain black base (Li, 2026-12-10 14:01). The base
              only shows through when the normal layer fades below
              the 50% baseline, so the bright side is unchanged.
              REVERT to background "#000" once real underlight photos
              exist for these leaders. Rendered only once the photo
              has loaded, so the initials still serve as the loading/
              failure placeholder. */}
          {photoLoaded && (
            <span aria-hidden style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 90% 70% at 50% 100%, #176b7c 0%, #0a3641 55%, #04141b 100%)" }} />
          )}
          <img
            key={attempt}
            ref={normalImgRef}
            src={src}
            srcSet={srcSet}
            sizes={sizes}
            alt={label}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            onError={handlePhotoError}
            onLoad={() => setPhotoLoaded(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block", filter: lightFilterFor(effPosShare, effTotalVotes), opacity: photoLoaded ? Math.max(0.3, normalOpacity) : 1, transition: "filter 0.7s, opacity 0.7s" }}
          />
        </>
      ) : null}
      {/* Cold wash (Li, 2026-12-10 14:21): blue-cyan tint over the
          photo while it darkens below 50%, echoing the underlight's
          cold light. Independent of the photo-load state, so the cold
          tint shows even while the photo is still loading. */}
      {coldWash > 0 && (
        <span
          aria-hidden
          style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            background: `linear-gradient(to top, rgba(34, 211, 238, ${(0.32 * coldWash).toFixed(2)}) 0%, rgba(59, 130, 246, ${(0.18 * coldWash).toFixed(2)}) 100%)`,
          }}
        />
      )}
      <StageLight posShare={effPosShare} totalVotes={effTotalVotes} hideCyan={!!effectivePair} />
      {grade && !hideRating && (
        <span
          style={{
            position: "absolute", top: 6, left: 6, width: bs.size, height: bs.size, zIndex: 2,
            borderRadius: "50%", background: GRADE_COLOR[grade] || "#9ca3af",
            color: "#fff", fontSize: bs.fontSize, fontWeight: bs.fontWeight,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "2px solid #fff",
          }}
        >
          {grade}
        </span>
      )}
      {/* +📷 contribute badge (Li, 2026-12-06): only on the initials
          fallback (no photo). Hovering/tapping shows the contribute tip.
          A <button> when onContribute is given (detail page — scrolls to
          the suggestion box); a plain <span> when not (homepage — the
          card is already a Link, so clicking navigates to the detail
          page; a nested <button> inside an <a> would be invalid). */}
      {(!src || failed) && contributeTip && (
        onContribute ? (
          <button
            type="button"
            title={contributeTip}
            aria-label={contributeTip}
            onClick={onContribute}
            style={{
              position: "absolute", right: 6, bottom: 6, zIndex: 2,
              minWidth: 30, height: 30, borderRadius: 999, border: "2px solid #fff",
              background: "#111827", color: "#fff", fontSize: 13, fontWeight: 700,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", padding: "0 6px", lineHeight: 1,
            }}
          >
            + 📷
          </button>
        ) : (
          <span
            title={contributeTip}
            style={{
              position: "absolute", right: 6, bottom: 6, zIndex: 2,
              minWidth: 30, height: 30, borderRadius: 999, border: "2px solid #fff",
              background: "#111827", color: "#fff", fontSize: 13, fontWeight: 700,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", padding: "0 6px", lineHeight: 1,
            }}
          >
            + 📷
          </span>
        )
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
  const bs = gradeBadgeSize(grade);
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
          style={{ width: size, height: size, objectFit: "cover", borderRadius: 8, display: "block", filter: lightFilterFor(posShare, totalVotes), transition: "filter 0.7s" }}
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
            position: "absolute", top: -6, left: -6, width: bs.size, height: bs.size, zIndex: 2,
            borderRadius: "50%", background: GRADE_COLOR[grade] || "#9ca3af",
            color: "#fff", fontSize: bs.fontSize, fontWeight: bs.fontWeight,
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
