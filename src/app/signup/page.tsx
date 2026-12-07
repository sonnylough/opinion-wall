// Opinion Wall — signup page.
// NOTE: self-contained client page — see the comment in login/page.tsx.
// A shared auth.tsx imported by a server-component page breaks static
// export in Next 14.2.5 (searchParams bailout + worker timeout).
// Real Supabase Auth (email + password). Registration rules:
// - disposable / temporary email domains are blocked;
// - max 2 accounts per device per 24 hours (server-checked);
// - Turnstile widget appears when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set
//   (verified server-side by Supabase Auth); without a key the page
//   does not pretend to be protected.

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import Turnstile from "@/components/Turnstile";
import { authInput, OAuthButtons, OrDivider, Crumb } from "@/components/AuthShared";

export default function SignupPage() {
  const { t, register, backendConfigured } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [oauthNote, setOauthNote] = useState("");
  const captchaRef = useRef("");
  // Turnstile tokens are single-use: a failed sign-up spends the token,
  // so remount the widget on failure to get a fresh one for the retry.
  const [turnstileKey, setTurnstileKey] = useState(0);

  const submit = async () => {
    setError("");
    setNotice("");
    const res = await register(name, email, password, captchaRef.current || undefined);
    if (res.error) {
      setError(res.error);
      captchaRef.current = "";
      setTurnstileKey((k) => k + 1);
      return;
    }
    if (res.needsEmailConfirmation) {
      setNotice("Account created — please check your email and click the confirmation link, then log in.");
      return;
    }
    window.location.assign("/profile/");
  };

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "24px 16px" }}>
      <Crumb current={t("signUp")} />
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "28px 28px 24px" }}>
        <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", textAlign: "center", fontSize: 30, margin: "0 0 12px" }}>{t("signUp")}</h1>
        <p style={{ color: "#4b5563", fontSize: 14, lineHeight: 1.6, margin: "0 0 20px" }}>{t("authDesc")}</p>
        {!backendConfigured && (
          <p style={{ background: "#fef3c7", borderRadius: 8, padding: 12, fontSize: 13 }}>
            The backend is not connected yet, so registration is unavailable. The site owner needs to add the Supabase URL and anon key in Cloudflare Pages first.
          </p>
        )}
        <OAuthButtons onNote={setOauthNote} />
        {oauthNote && <p style={{ color: "#6b7280", fontSize: 13, margin: "10px 0 0" }}>{oauthNote}</p>}
        <OrDivider label={t("orDivider")} />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} type="email" style={authInput} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("displayNamePlaceholder")} style={authInput} />
        <input
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPlaceholderSignup")}
          type="password" style={authInput}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        />
        {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
        {notice && <p style={{ color: "#15803d", fontSize: 13 }}>{notice}</p>}
        <Turnstile key={turnstileKey} onToken={(tok) => { captchaRef.current = tok; }} />
        <button onClick={() => void submit()} style={{ width: "100%", padding: "12px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
          {t("signUpLoginBtn")}
        </button>
        <p style={{ textAlign: "center", fontSize: 14, marginTop: 16, marginBottom: 0 }}>
          {t("alreadyAccountQ")}{" "}
          <Link href="/login">{t("login")}</Link>
        </p>
      </div>
    </div>
  );
}
