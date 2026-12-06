// Opinion Wall — signup page.
// NOTE: self-contained client page — see the comment in login/page.tsx.
// A shared auth.tsx imported by a server-component page breaks static
// export in Next 14.2.5 (searchParams bailout + worker timeout).
// Real Supabase Auth (email + password). Registration rules:
// - disposable / temporary email domains are blocked;
// - max 2 accounts per device per 24 hours (server-checked);
// - Turnstile widget appears when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set
//   (verified server-side by Supabase Auth); without a key the page
//   says so instead of pretending to be protected.

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import Turnstile, { isTurnstileConfigured } from "@/components/Turnstile";

export default function SignupPage() {
  const { t, register, backendConfigured } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [oauthNote, setOauthNote] = useState("");
  const captchaRef = useRef("");

  const submit = async () => {
    setError("");
    setNotice("");
    const res = await register(name, email, password, captchaRef.current || undefined);
    if (res.error) { setError(res.error); return; }
    if (res.needsEmailConfirmation) {
      setNotice("Account created — please check your email and click the confirmation link, then log in.");
      return;
    }
    window.location.assign("/profile/");
  };

  const input: React.CSSProperties = {
    display: "block", width: "100%", boxSizing: "border-box",
    padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db",
    fontSize: 15, marginBottom: 10,
  };

  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: "48px 16px" }}>
      <h1 style={{ color: "#10233f", textAlign: "center" }}>{t("signUp")}</h1>
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20 }}>
        {!backendConfigured && (
          <p style={{ background: "#fef3c7", borderRadius: 8, padding: 12, fontSize: 13 }}>
            The backend is not connected yet, so registration is unavailable. The site owner needs to add the Supabase URL and anon key in Cloudflare Pages first.
          </p>
        )}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name" style={input} />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" type="email" style={input} />
        <input
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 characters)"
          type="password" style={input}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        />
        {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
        {notice && <p style={{ color: "#15803d", fontSize: 13 }}>{notice}</p>}
        <Turnstile onToken={(tok) => { captchaRef.current = tok; }} />
        {!isTurnstileConfigured() && (
          <p style={{ fontSize: 12, color: "#9ca3af" }}>
            Spam check (Turnstile) is not configured yet — registration still works, with the disposable-email block and the 2-accounts-per-device-per-day limit.
          </p>
        )}
        <button onClick={() => void submit()} style={{ width: "100%", padding: "12px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
          {t("signUp")}
        </button>
        <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
          <button onClick={() => setOauthNote("Google sign-in is coming soon — please continue with email for now.")} style={{ padding: "10px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>
            Continue with Google
          </button>
          <button onClick={() => setOauthNote("X sign-in is coming soon — please continue with email for now.")} style={{ padding: "10px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>
            Continue with X
          </button>
          {oauthNote && <p style={{ color: "#6b7280", fontSize: 13, margin: 0 }}>{oauthNote}</p>}
        </div>
        <p style={{ textAlign: "center", fontSize: 14, marginTop: 16 }}>
          Already have an account? <Link href="/login">Login</Link>
        </p>
        <p style={{ fontSize: 12, color: "#6b7280", textAlign: "center" }}>
          Registration is free. Disposable email addresses are blocked; max 2 accounts per device per day.
        </p>
      </div>
    </div>
  );
}
