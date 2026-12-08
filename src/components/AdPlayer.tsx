// Opinion Wall — 15-second ad corner player.
// Spec (Li, 2026-12-05/06):
// - Appears in the BOTTOM-RIGHT corner, never fullscreen.
// - Countdown 15 -> 0 in the TOP-LEFT, wall-clock from the moment the user
//   taps Watch (100ms ticks, Date.now diff) — buffering never stretches it.
// - Speaker (mute/unmute) BOTTOM-RIGHT. Enlarge TOP-RIGHT: moves the player
//   to the CENTER, larger; tap again to shrink back. NOT fullscreen.
// - Top line: "Please bear with the ads for 15 seconds, it helps keep the
//   site running."  One advertiser link only: a single full-width button
//   under the video (Civio -> civiolearn.com, Bosstich -> bosstich.com).
// - Default WITH SOUND: muted=false, volume=1, play() inside the tap
//   gesture. If a strict browser still refuses sound autoplay, the video
//   stays unmuted and a "Tap to play with sound" button retries on tap.
// - When the 15s ends, a small X appears; closing only dismisses the
//   player — the POST button unlocks only when the server issues the
//   token (PostComposer.onAdFinished). The countdown here is display
//   only. The server enforces the 15s: PostComposer calls
//   start_ad_watch when Watch is tapped and issue_ad_token when the
//   countdown ends (see lib/supabase.ts); the post RPC only accepts a
//   server-issued, unused, unexpired token.

"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";

export type AdKind = "civio" | "bosstich";

export const ADS: Record<AdKind, { src: string; site: string; label: string; brand: string }> = {
  civio: {
    src: "/ads/civio-ad.mp4",
    site: "https://civiolearn.com/",
    label: "civiolearn.com",
    brand: "Civio",
  },
  bosstich: {
    src: "/ads/bosstich-ad.mp4",
    site: "https://bosstich.com/",
    label: "bosstich.com",
    brand: "Bosstich",
  },
};

export function pickAd(): AdKind {
  return Math.random() < 0.5 ? "civio" : "bosstich";
}

// Preload + pre-buffer both ads shortly after the page opens so tapping
// Watch starts playback immediately instead of loading for seconds.
export function preloadAds() {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    for (const ad of Object.values(ADS)) {
      try {
        const v = document.createElement("video");
        v.preload = "auto";
        v.src = ad.src;
        v.load();
      } catch { /* ignore */ }
    }
  }, 600);
}

export default function AdPlayer({
  ad, onFinished, onClose,
}: {
  ad: AdKind;
  onFinished: () => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const cfg = ADS[ad];
  const videoRef = useRef<HTMLVideoElement>(null);
  const startRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  const [remaining, setRemaining] = useState(15);
  const [finished, setFinished] = useState(false);
  const [muted, setMuted] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Start playback in the tap gesture's wake: muted=false, volume=1.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.defaultMuted = false;
    v.volume = 1;
    v.play()
      .then(() => { setPlaying(true); setNeedsTap(false); })
      .catch(() => {
        // Strict browser refused sound autoplay: stay unmuted, let the
        // user tap once to start with sound. Never silently go muted.
        setNeedsTap(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Strict wall-clock countdown from mount (the Watch tap), 100ms ticks.
  useEffect(() => {
    const id = window.setInterval(() => {
      const elapsed = (Date.now() - startRef.current) / 1000;
      const left = Math.max(0, 15 - elapsed);
      setRemaining(Math.ceil(left));
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        setFinished(true);
        onFinished();
        window.clearInterval(id);
      }
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    const v = videoRef.current;
    const next = !muted;
    setMuted(next);
    if (v) v.muted = next;
  };

  const tapToPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.volume = 1;
    v.play().then(() => { setPlaying(true); setNeedsTap(false); }).catch(() => { /* still blocked; user can retry */ });
  };

  const box: React.CSSProperties = enlarged
    ? {
        position: "fixed", left: "50%", top: "50%",
        transform: "translate(-50%, -50%)",
        width: "min(92vw, 720px)", zIndex: 90,
      }
    : {
        position: "fixed", right: 16, bottom: 16,
        width: "min(92vw, 360px)", zIndex: 90,
      };

  return (
    <div style={box} role="dialog" aria-label="Advertisement player">
      <div
        style={{
          background: "#10233f", color: "#fff", borderRadius: 12,
          overflow: "hidden", boxShadow: "0 12px 40px rgba(0,0,0,.45)",
          border: "1px solid #1e3a5f",
        }}
      >
        {/* Top line — the one sentence, nothing more. */}
        <div style={{ padding: "8px 12px", fontSize: 13, lineHeight: 1.35, background: "#0b1a30" }}>
          {t("adTopLine")}
        </div>

        <div style={{ position: "relative", background: "#000" }}>
          <video
            ref={videoRef}
            src={cfg.src}
            playsInline
            preload="auto"
            style={{ display: "block", width: "100%", aspectRatio: "16/9", background: "#000" }}
            onEnded={() => { /* countdown already governs unlock */ }}
          />
          {/* Countdown — top-left, 15 -> 0 */}
          <div
            style={{
              position: "absolute", top: 8, left: 8, minWidth: 34, textAlign: "center",
              background: "rgba(0,0,0,.65)", color: "#fff", borderRadius: 999,
              padding: "3px 9px", fontWeight: 700, fontSize: 14,
            }}
            aria-live="polite"
          >
            {finished ? "✓" : remaining}
          </div>
          {/* Enlarge / shrink — top-right */}
          <button
            onClick={() => setEnlarged((e) => !e)}
            aria-label={enlarged ? t("shrink") : t("enlarge")}
            style={{
              position: "absolute", top: 8, right: 8, width: 32, height: 32,
              borderRadius: "50%", border: "none", background: "rgba(0,0,0,.65)",
              color: "#fff", fontSize: 15, cursor: "pointer",
            }}
          >
            {enlarged ? "⤡" : "⤢"}
          </button>
          {/* Speaker — bottom-right */}
          <button
            onClick={toggleMute}
            aria-label={muted ? t("unmute") : t("mute")}
            style={{
              position: "absolute", bottom: 8, right: 8, width: 32, height: 32,
              borderRadius: "50%", border: "none", background: "rgba(0,0,0,.65)",
              color: "#fff", fontSize: 15, cursor: "pointer",
            }}
          >
            {muted ? "🔇" : "🔊"}
          </button>
          {/* Close X — only after the 15s finish */}
          {finished && (
            <button
              onClick={onClose}
              aria-label={t("close")}
              style={{
                position: "absolute", top: 8, right: 48, width: 32, height: 32,
                borderRadius: "50%", border: "none", background: "#fff",
                color: "#10233f", fontSize: 16, fontWeight: 700, cursor: "pointer",
              }}
            >
              ✕
            </button>
          )}
          {needsTap && !playing && (
            <button
              onClick={tapToPlay}
              style={{
                position: "absolute", inset: 0, background: "rgba(0,0,0,.55)",
                color: "#fff", border: "none", fontSize: 15, cursor: "pointer",
              }}
            >
              ▶ Tap to play with sound
            </button>
          )}
        </div>

        {/* Progress bar */}
        <div style={{ height: 4, background: "#1e3a5f" }}>
          <div
            style={{
              height: "100%", background: "#f2b33d",
              width: `${((15 - remaining) / 15) * 100}%`,
              transition: "width .1s linear",
            }}
          />
        </div>

        <div style={{ padding: "8px 12px", fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>{finished ? t("adFinished") : `${t("adPlaying")}, ${remaining}s`}</span>
          <span style={{ color: "#9fb6d1" }}>{cfg.brand}</span>
        </div>

        {/* The ONE advertiser link: a single full-width button. */}
        <a
          href={cfg.site}
          target="_blank"
          rel="noopener sponsored"
          style={{
            display: "block", textAlign: "center", background: "#f2b33d",
            color: "#10233f", fontWeight: 700, padding: "10px 12px",
            textDecoration: "none", fontSize: 14,
          }}
        >
          {t("visitSite")}: {cfg.label} ↗
        </a>
      </div>
    </div>
  );
}
