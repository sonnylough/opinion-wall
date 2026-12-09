// Opinion Wall — shared auth-page pieces (Google / X buttons, "or"
// divider, breadcrumb) used by /login and /signup.

"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase";

export function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

export function XLogo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export const authInput: React.CSSProperties = {
  display: "block", width: "100%", boxSizing: "border-box",
  padding: "12px 14px", borderRadius: 8, border: "1px solid #d1d5db",
  fontSize: 15, marginBottom: 10, background: "#fff",
};

export function OAuthButtons({ onNote }: { onNote: (msg: string) => void }) {
  // X login must use provider "x", NOT "twitter" (Li, 2026-12-08).
  // Supabase has two Twitter entries: "twitter" is the legacy OAuth 1.0a
  // provider (deprecated, disabled in this project), while the
  // X / Twitter (OAuth 2.0) provider is keyed "x". Sending "twitter"
  // hit the disabled legacy provider and Supabase returned 400
  // "Unsupported provider: provider is not enabled" even though the
  // OAuth 2.0 entry was enabled with correct credentials.
  async function oauth(provider: "google" | "x") {
    if (!supabase) {
      onNote("Sign-in is not available right now — the backend is not connected yet.");
      return;
    }
    // PKCE fix (Li, 2026-12-09): the OAuth code verifier lives in
    // localStorage, which is per-origin. The site serves both apex and
    // www, but Supabase's Site URL is www, so a login started on apex
    // came back on www where the verifier is missing — the first login
    // never stuck and only the second one (started on www) worked.
    // Return to the origin the user is already on, so the verifier is
    // always found and the first login sticks.
    const origin = window.location.origin;
    const sameOrigin =
      /^https:\/\/(www\.)?opinionwall\.net$/.test(origin) ||
      origin === "https://opinion-wall.pages.dev";
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: sameOrigin ? { redirectTo: origin + "/" } : {},
    });
    if (error) {
      onNote(
        provider === "google"
          ? "Google sign-in is not enabled yet — please continue with email for now."
          : "X sign-in is not enabled yet — please continue with email for now."
      );
    }
  }
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <button
        onClick={() => oauth("google")}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "11px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#111827" }}
      >
        <GoogleG /> Continue with Google
      </button>
      <button
        onClick={() => oauth("x")}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "11px", borderRadius: 8, border: "none", background: "#000", color: "#fff", cursor: "pointer", fontSize: 15, fontWeight: 600 }}
      >
        <XLogo /> Continue with X
      </button>
    </div>
  );
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "18px 0", color: "#9ca3af", fontSize: 13 }}>
      <span style={{ flex: 1, height: 1, background: "#e5e7eb" }} />
      {label}
      <span style={{ flex: 1, height: 1, background: "#e5e7eb" }} />
    </div>
  );
}

export function Crumb({ current }: { current: string }) {
  const { t } = useApp();
  return (
    <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
      <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
      {" › "}{current}
    </div>
  );
}
