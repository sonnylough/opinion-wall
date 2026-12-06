// Opinion Wall — post composer.
// Two versions, by login state (Li, 2026-12-05/06):
// - LOGGED IN: green "Post positive reason, one vote" / red
//   "Post negative reason, count one vote" — direct post, no ad, and the
//   small text under the buttons is NOT shown. Limits: 1000 chars, or
//   4000 for Pro / supporter members.
// - ANONYMOUS: buttons start GRAY and disabled, labelled
//   "Watch 15 seconds ads to post". Tapping Watch opens the corner ad
//   player AND starts a server ad-watch session; when the 15s end the
//   server issues a one-time token (2 min TTL) and the buttons turn
//   colored. The post RPC verifies that token server-side.
//   Without a configured backend the ad still plays for preview, but
//   submitting says plainly that the backend is not configured — no
//   fake post is ever created.
//   Under the buttons (anonymous only): "Login and you won't need to
//   watch the 15-second ad to post" + a "Sign up now" link to /signup.
// B-level accusations need a source link: the composer asks for one
// gently and resubmits with it; no violation is recorded.

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Leader } from "@/data/leaders";
import { useApp } from "@/lib/store";
import AdPlayer, { AdKind, pickAd, preloadAds } from "./AdPlayer";

export default function PostComposer({ leader }: { leader: Leader }) {
  const { t, user, submitPost, startAdWatch, finishAdWatch, charLimit, backendConfigured } = useApp();
  const [text, setText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [needsSource, setNeedsSource] = useState(false);
  const [stance, setStance] = useState<"positive" | "negative">("positive");
  const [agreed, setAgreed] = useState(false);
  const [showAd, setShowAd] = useState(false);
  const [adKind, setAdKind] = useState<AdKind>("civio");
  const [unlocked, setUnlocked] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const watchIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => { preloadAds(); }, []);

  const isMember = !!user;
  const limit = charLimit();
  const canPost = isMember || unlocked;
  const overLimit = text.length > limit;

  const watchAd = async () => {
    setAdKind(pickAd());
    setShowAd(true);
    // Server watch session starts at the tap (server timestamp).
    watchIdRef.current = await startAdWatch(leader.slug);
  };

  const onAdFinished = async () => {
    // Server issues the token only if >= 15s elapsed server-side.
    tokenRef.current = watchIdRef.current ? await finishAdWatch(watchIdRef.current) : null;
    setUnlocked(true);
  };

  const submit = async () => {
    setError("");
    if (text.trim().length < 10) { setError("Please write at least 10 characters."); return; }
    if (overLimit) { setError(`Posts are limited to ${limit} characters for your account.`); return; }
    if (!agreed) { setError("Please agree to the posting rules first."); return; }
    if (!isMember && !unlocked) { setError("Please watch the 15-second ad first."); return; }
    if (!backendConfigured) {
      setError("Backend is not configured yet, so this post cannot be submitted. The site owner needs to connect Supabase first — no post was created.");
      return;
    }
    const res = await submitPost(leader, stance, text, needsSource ? sourceUrl : undefined, tokenRef.current);
    if (res.needsSource) {
      setNeedsSource(true);
      setError(res.error || "This serious accusation needs a cited source. Add a source link below and resubmit — no violation is recorded.");
      return;
    }
    if (!res.ok) { setError(res.error || "Could not post. Please try again."); return; }
    tokenRef.current = null;
    watchIdRef.current = null;
    setText("");
    setSourceUrl("");
    setNeedsSource(false);
    setUnlocked(false);
    setDone(true);
    window.setTimeout(() => setDone(false), 4000);
  };

  const btnBase: React.CSSProperties = {
    flex: 1, padding: "12px 10px", borderRadius: 10, border: "none",
    fontSize: 15, fontWeight: 700, cursor: "pointer",
  };

  return (
    <section style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginTop: 24, background: "#fff" }}>
      <div role="radiogroup" aria-label="Stance" style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 14 }}>
        <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input type="radio" name="stance" checked={stance === "positive"} onChange={() => setStance("positive")} />
          ● {t("positive")} {t("pros")}
        </label>
        <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input type="radio" name="stance" checked={stance === "negative"} onChange={() => setStance("negative")} />
          ○ {t("negative")} {t("cons")}
        </label>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("writeReason")}
        rows={4}
        style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15, resize: "vertical" }}
      />
      <div style={{ fontSize: 12, color: overLimit ? "#dc2626" : "#6b7280", textAlign: "right", marginTop: 4 }}>
        {text.length} / {limit}
      </div>

      {needsSource && (
        <div style={{ marginTop: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Source link (official source or wire service, e.g. AP / Reuters / BBC / .gov):
          </label>
          <input
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://…"
            type="url"
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, marginTop: 4 }}
          />
          <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>
            With a source, the post is published with a source label. Without one it cannot be published — but no violation is recorded.
          </p>
        </div>
      )}

      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginTop: 8, cursor: "pointer" }}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{t("agreeRules")}</span>
      </label>

      {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
      {done && <p style={{ color: "#15803d", fontSize: 13 }}>✓ Posted. Thank you for contributing.</p>}

      <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
        {isMember ? (
          <>
            <button onClick={() => { setStance("positive"); void submit(); }} style={{ ...btnBase, background: "#16a34a", color: "#fff" }}>
              {t("postPositive")}
            </button>
            <button onClick={() => { setStance("negative"); void submit(); }} style={{ ...btnBase, background: "#dc2626", color: "#fff" }}>
              {t("postNegative")}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={canPost ? () => { setStance("positive"); void submit(); } : () => void watchAd()}
              style={{ ...btnBase, background: canPost ? "#16a34a" : "#9ca3af", color: "#fff" }}
            >
              {canPost ? t("postPositive") : t("watchAdToPost")}
            </button>
            <button
              onClick={canPost ? () => { setStance("negative"); void submit(); } : () => void watchAd()}
              style={{ ...btnBase, background: canPost ? "#dc2626" : "#9ca3af", color: "#fff" }}
            >
              {canPost ? t("postNegative") : t("watchAdToPost")}
            </button>
          </>
        )}
      </div>

      {/* Anonymous-only hint under the buttons */}
      {!isMember && (
        <p style={{ fontSize: 13, color: "#6b7280", marginTop: 10 }}>
          {t("adMemberHint")}{" "}
          <Link href="/signup" style={{ color: "#2563eb", fontWeight: 600 }}>{t("signUpNow")}</Link>
        </p>
      )}

      {showAd && (
        <AdPlayer
          ad={adKind}
          onFinished={() => void onAdFinished()}
          onClose={() => setShowAd(false)}
        />
      )}
    </section>
  );
}
