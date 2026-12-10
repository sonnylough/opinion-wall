// Opinion Wall — Cloudflare Turnstile widget (signup spam defence).
// Renders only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured.
// The key is set in Cloudflare Pages (Settings → Variables and secrets);
// changing it requires a redeploy because NEXT_PUBLIC_* values are
// inlined at build time. Server-side verification is done by Supabase
// Auth CAPTCHA protection (secret key lives in Supabase, never here).
// CAUTION (Li, 2026-12-07): the Pages variable must hold the SITE key
// only. The secret key was once pasted there by mistake — it leaked
// into the public JS bundle and had to be rotated. Never put the
// secret key in any NEXT_PUBLIC_* variable.
// The token is passed to Supabase Auth signUp as captchaToken; Supabase
// verifies it server-side when Turnstile is enabled in the Supabase
// dashboard (Authentication -> Turnstile). No key = no widget, and the
// signup page says so honestly instead of pretending to be protected.

"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export function isTurnstileConfigured(): boolean {
  return SITE_KEY.length > 0;
}

export type TurnstileStatus = "loading" | "ready" | "expired" | "failed";

// D01 (2026-12-10): report widget status so auth pages can disable the
// submit button until a fresh captcha token is ready, and show an
// actionable hint instead of sending a request that Supabase will
// refuse with a raw captcha error.
export default function Turnstile({ onToken, onStatus }: { onToken: (token: string) => void; onStatus?: (s: TurnstileStatus) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const tokenRef = useRef(onToken);
  tokenRef.current = onToken;
  const statusRef = useRef(onStatus);
  statusRef.current = onStatus;
  const report = (s: TurnstileStatus) => { if (statusRef.current) statusRef.current(s); };

  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    report("loading");
    let widgetId = "";
    const render = () => {
      if (!window.turnstile || !ref.current) return;
      try {
        widgetId = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          callback: (token: string) => { tokenRef.current(token); report("ready"); },
          "expired-callback": () => { tokenRef.current(""); report("expired"); },
          "error-callback": () => { setFailed(true); report("failed"); },
        });
      } catch { setFailed(true); report("failed"); }
    };
    if (window.turnstile) { render(); return; }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.defer = true;
    script.onload = render;
    script.onerror = () => { setFailed(true); report("failed"); };
    document.head.appendChild(script);
    return () => { if (widgetId && window.turnstile) { try { window.turnstile.reset(widgetId); } catch { /* noop */ } } };
  }, []);

  if (!SITE_KEY) return null;
  if (failed) {
    return (
      <p style={{ fontSize: 12, color: "#9ca3af" }}>
        Spam check failed to load — you can still sign up; the check will run again next time.
      </p>
    );
  }
  return <div ref={ref} style={{ margin: "12px 0" }} />;
}
