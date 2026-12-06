// Opinion Wall — login page.
// NOTE: this page is intentionally self-contained ("use client" at the
// top of the page file). In Next 14.2.5 with `output: "export"`, a
// server-component page that imports a client component from a SHARED
// file (src/app/auth.tsx) makes static generation bail out on
// searchParams and hang until the worker times out. Inlining the form
// here (and in signup/page.tsx) fixes it — verified with a minimal repro.
// Real Supabase Auth (email + password). No OAuth is configured:
// Google / X buttons say so honestly instead of pretending to work.

"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/store";

export default function LoginPage() {
  const { t, login, backendConfigured } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [oauthNote, setOauthNote] = useState("");

  const submit = async () => {
    const err = await login(email, password);
    if (err) setError(err);
    // Static export: plain navigation instead of useRouter (which would
    // force dynamic rendering and break the Cloudflare Pages build).
    else window.location.assign("/profile/");
  };

  const input: React.CSSProperties = {
    display: "block", width: "100%", boxSizing: "border-box",
    padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db",
    fontSize: 15, marginBottom: 10,
  };

  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: "48px 16px" }}>
      <h1 style={{ color: "#10233f", textAlign: "center" }}>{t("login")}</h1>
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20 }}>
        {!backendConfigured && (
          <p style={{ background: "#fef3c7", borderRadius: 8, padding: 12, fontSize: 13 }}>
            The backend is not connected yet, so login is unavailable. The site owner needs to add the Supabase URL and anon key in Cloudflare Pages first.
          </p>
        )}
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" type="email" style={input} />
        <input
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 characters)"
          type="password" style={input}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        />
        {error && <p style={{ color: "#dc2626", fontSize: 13 }}>{error}</p>}
        <button onClick={() => void submit()} style={{ width: "100%", padding: "12px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
          {t("login")}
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
          No account yet? <Link href="/signup">{t("signUp")}</Link>
        </p>
      </div>
    </div>
  );
}
