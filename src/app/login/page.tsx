// Opinion Wall — login page.
// NOTE: self-contained client page — see the comment in the original file:
// in Next 14.2.5 with `output: "export"`, a server-component page that
// imports a client component from a SHARED file makes static generation
// bail out on searchParams. Inlining the form here fixes it.
// Real Supabase Auth (email + password). No OAuth is configured:
// Google / X buttons say so honestly instead of pretending to work.
// Turnstile widget appears when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set
// (verified server-side by Supabase Auth) — it MUST be on this page
// too: Supabase's CAPTCHA protection is global, so once it is enabled
// in the dashboard, sign-in without a captcha token is refused just
// like sign-up. Without the key the page keeps working, unprotected.

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import Turnstile from "@/components/Turnstile";
import { authInput, OAuthButtons, OrDivider, Crumb } from "@/components/AuthShared";

export default function LoginPage() {
  const { t, login, backendConfigured } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [oauthNote, setOauthNote] = useState("");
  const captchaRef = useRef("");
  // Turnstile tokens are single-use: a failed sign-in spends the token,
  // so remount the widget on failure to get a fresh one for the retry.
  const [turnstileKey, setTurnstileKey] = useState(0);

  const submit = async () => {
    const err = await login(email, password, captchaRef.current || undefined);
    if (err) {
      setError(err);
      captchaRef.current = "";
      setTurnstileKey((k) => k + 1);
    }
    // Static export: plain navigation instead of useRouter (which would
    // force dynamic rendering and break the Cloudflare Pages build).
    else window.location.assign("/profile/");
  };

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "24px 16px" }}>
      <Crumb current={t("login")} />
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "28px 28px 24px" }}>
        <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", textAlign: "center", fontSize: 30, margin: "0 0 12px" }}>{t("login")}</h1>
        <p style={{ color: "#4b5563", fontSize: 14, lineHeight: 1.6, margin: "0 0 20px" }}>{t("authDesc")}</p>
        {!backendConfigured && (
          <p style={{ background: "#fef3c7", borderRadius: 8, padding: 12, fontSize: 13 }}>
            The backend is not connected yet, so login is unavailable. The site owner needs to add the Supabase URL and anon key in Cloudflare Pages first.
          </p>
        )}
        <OAuthButtons onNote={setOauthNote} />
        {oauthNote && <p style={{ color: "#6b7280", fontSize: 13, margin: "10px 0 0" }}>{oauthNote}</p>}
        <OrDivider label={t("orDivider")} />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} type="email" style={authInput} />
        <input
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPlaceholderLogin")}
          type="password" style={authInput}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        />
        {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
        <Turnstile key={turnstileKey} onToken={(tok) => { captchaRef.current = tok; }} />
        <button onClick={() => void submit()} style={{ width: "100%", padding: "12px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
          {t("login")}
        </button>
        <p style={{ textAlign: "center", fontSize: 14, marginTop: 16, marginBottom: 0 }}>
          {t("noAccountYetQ")}{" "}
          <Link href="/signup">{t("signUp")}</Link>
        </p>
      </div>
    </div>
  );
}
