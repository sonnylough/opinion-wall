// Opinion Wall — Upload Portrait (dedicated page, Li 2026-12-06).
// Direct local upload, no Wikimedia step. Rules (fixed, Li 2026-12-06
// 22:11-22:12): exactly 1200 x 1600 px, JPEG only (max 5MB), clearly
// illustrated / artistic portrait, faithful likeness, text-to-image
// only. The file goes to Supabase Storage bucket "portraits" (the
// owner creates it in the Dashboard — see README), then the public URL
// is stored via suggest_portrait for owner review; +10 points only on
// approval. Client-side checks (type, size, exact dimensions) run
// before anything is uploaded; a missing bucket or failed upload is
// reported honestly, never faked as success.

"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type Leader } from "@/data/leaders";
import { useApp, leaderName } from "@/lib/store";
import { supabase, reviewPortrait } from "@/lib/supabase";
import { getDeviceHash } from "@/lib/device";

const MAX_BYTES = 5 * 1024 * 1024;
const LICENSES = ["Public domain", "CC0", "CC BY", "CC BY-SA", "AI-generated"];

function UploadPortraitInner() {
  const { t, lang, user, authReady, suggestPortraitTo, allLeaders } = useApp();
  const params = useSearchParams();
  const slugParam = params.get("leader") || "";
  // Merged roster (Li, 2026-12-07): leaders added from the site live
  // only in the DB, so the lookup runs against allLeaders() (static +
  // DB). allLeaders starts as the static roster and grows when the DB
  // load lands, so a DB-only slug resolves a moment after first paint
  // instead of showing "invalid leader".
  const [leader, setLeader] = useState<Leader | null>(null);
  const [badSlug, setBadSlug] = useState(false);
  useEffect(() => {
    if (!slugParam) { setLeader(null); setBadSlug(false); return; }
    const found = allLeaders.find((l) => l.slug === slugParam);
    setLeader(found ?? null);
    setBadSlug(!found);
  }, [slugParam, allLeaders]);
  const [query, setQuery] = useState("");
  // Default license is AI-generated (Li, 2026-12-07): local upload is
  // for self-made images, usually AI-made; the old "Public domain"
  // default silently produced a portrait that never displays (the
  // detail page and homepage only show DB photos licensed AI-generated).
  // All five licenses stay selectable in the dropdown.
  const [license, setLicense] = useState("AI-generated");
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState("");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // Stale-error fix (Li, 2026-12-07): a "Please log in" error from a
  // submit that ran while logged out stayed on screen after login,
  // because the error is only cleared by the next submit. Clear it
  // whenever the login state changes, so the page never shows a
  // login error while the header shows the user logged in.
  useEffect(() => { setError(""); }, [user]);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const clearFile = () => {
    setFile(null);
    setFileName("");
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setDims(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const onFile = (f: File | undefined) => {
    setError("");
    setMsg("");
    setDone(false);
    if (!f) return;
    // JPEG only: MIME type wins; an empty type falls back to the .jpg
    // extension (some browsers report no type for local files).
    const isJpeg = f.type === "image/jpeg" || (f.type === "" && /\.jpe?g$/i.test(f.name));
    if (!isJpeg) {
      clearFile();
      setError(t("uploadErrorType"));
      return;
    }
    if (f.size > MAX_BYTES) {
      clearFile();
      setError(t("uploadErrorTooBig"));
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w !== 1200 || h !== 1600) {
        URL.revokeObjectURL(url);
        clearFile();
        setError(
          t("uploadErrorDimensions").replace("{w}", String(w)).replace("{h}", String(h)),
        );
        return;
      }
      if (preview) URL.revokeObjectURL(preview);
      setFile(f);
      setFileName(f.name);
      setPreview(url);
      setDims({ w, h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      clearFile();
      setError(t("uploadErrorType"));
    };
    img.src = url;
  };

  const submit = async () => {
    setError("");
    setMsg("");
    if (!leader) {
      setError(t("uploadLeaderInvalid"));
      return;
    }
    if (!file || !dims) {
      setError(t("uploadErrorNoFile"));
      return;
    }
    if (!supabase) {
      setError(t("backendNotConfigured"));
      return;
    }
    setBusy(true);
    const path = `${leader.slug}/${getDeviceHash()}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("portraits")
      .upload(path, file, { contentType: "image/jpeg", upsert: false });
    if (upErr) {
      setBusy(false);
      // Honest failure: nothing was submitted. The usual cause is the
      // "portraits" bucket not existing yet (owner creates it in the
      // Supabase Dashboard — see README).
      setError(t("uploadErrorUploadFailed").replace("{detail}", upErr.message));
      return;
    }
    const { data } = supabase.storage.from("portraits").getPublicUrl(path);
    const res = await suggestPortraitTo(leader.slug, data.publicUrl, license);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDone(true);
    setMsg(t("uploadSuccess"));
    // Auto-review (Li, 2026-12-07): the review-portrait function
    // checks the image (1200×1600 JPEG gate + AI vision) and, when it
    // passes, approves it on the spot — no owner click needed. When it
    // does not pass, the portrait simply stays pending for review in
    // /admin. Fire-and-forget; the upload already succeeded either way.
    if (res.id) {
      void reviewPortrait(data.publicUrl, leaderName(leader, lang), res.id).then((r) => {
        if (!r.unavailable && r.auto_approved) {
          setMsg(`${t("adminAutoApproved")} — ${t("uploadSuccess")}`);
        }
      });
    }
  };

  const q = query.trim().toLowerCase();
  const matches = q
    ? allLeaders.filter(
        (l) => l.nameEn.toLowerCase().includes(q) || l.nameZh.includes(query.trim()),
      ).slice(0, 8)
    : [];

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "24px 16px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}{t("uploadTitle")}
      </div>
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "28px 28px 24px" }}>
        <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", textAlign: "center", fontSize: 30, margin: "0 0 12px" }}>{t("uploadTitle")}</h1>
        {leader && (
          <p style={{ fontSize: 14, color: "#374151", margin: "0 0 8px" }}>
            {t("uploadFor").replace("{name}", leaderName(leader, lang))}
            {" · "}
            <Link href={`/leader/${leader.slug}`} style={{ color: "#2563eb", textDecoration: "none" }}>
              {t("uploadViewLeader").replace("{name}", leaderName(leader, lang))}
            </Link>
            {" · "}
            <button
              type="button"
              onClick={() => { setLeader(null); setBadSlug(false); clearFile(); setError(""); setMsg(""); setDone(false); }}
              style={{ border: "none", background: "none", color: "#2563eb", cursor: "pointer", fontSize: 14, padding: 0 }}
            >
              {t("uploadPickLabel")}
            </button>
          </p>
        )}
        <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12, marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{t("uploadRulesTitle")}</div>
          <ul style={{ fontSize: 13, color: "#374151", lineHeight: 1.7, margin: "0 0 8px", paddingLeft: 18 }}>
            <li>{t("uploadRuleSize")}</li>
            <li>{t("uploadRuleFormat")}</li>
            <li>{t("uploadRuleStyle")}</li>
            <li>{t("uploadRuleScene")}</li>
            <li>{t("uploadRuleImg2Img")}</li>
          </ul>
          <Link href="/portrait-guide" style={{ color: "#2563eb", textDecoration: "none", fontSize: 13 }}>{t("guideLink")}</Link>
        </div>
        {!leader && (
          <>
            {badSlug && <p style={{ fontSize: 14, color: "#b45309", margin: "0 0 12px" }}>{t("uploadLeaderInvalid")}</p>}
            <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{t("uploadPickLabel")}</label>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("uploadPickPlaceholder")}
              style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15 }}
            />
            {matches.map((l) => (
              <button
                key={l.slug}
                type="button"
                onClick={() => { setLeader(l); setBadSlug(false); setQuery(""); setError(""); }}
                style={{ display: "block", width: "100%", textAlign: "left", marginTop: 8, padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer", fontSize: 14 }}
              >
                {leaderName(l, lang)}
                <span style={{ color: "#6b7280" }}> · {l.roleEn}</span>
              </button>
            ))}
            {q && matches.length === 0 && <p style={{ fontSize: 14, marginTop: 12 }}>{t("uploadNoMatch")}</p>}
          </>
        )}
        {/* Wait for auth to settle (authReady) before deciding: while the
            session is still loading, user is null and the page would
            wrongly show "log in" — the admin "+ 📷" flow (Li, 2026-12-09)
            looked like an auto logout because of this. */}
        {leader && !authReady && (
          <p style={{ fontSize: 14, color: "#6b7280", margin: "0 0 12px" }}>{t("loading")}</p>
        )}
        {leader && authReady && !user && (
          <div style={{ background: "#f3f4f6", borderRadius: 8, padding: 16, textAlign: "center" }}>
            <p style={{ fontSize: 14, color: "#374151", margin: "0 0 12px" }}>{t("uploadLoginOnly")}</p>
            <Link href="/login" style={{ display: "inline-block", padding: "10px 22px", borderRadius: 999, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>{t("logInSignUp")}</Link>
          </div>
        )}
        {leader && authReady && user && !done && (
          <>
            <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{t("uploadFileLabel")}</label>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,.jpg,.jpeg"
              onChange={(e) => onFile(e.target.files?.[0])}
              style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 }}
            />
            {preview && dims && (
              <div style={{ marginTop: 12 }}>
                <img
                  src={preview}
                  alt={fileName}
                  style={{ display: "block", width: 180, aspectRatio: "3 / 4", objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }}
                />
                <p style={{ fontSize: 12, color: "#6b7280", margin: "6px 0 0" }}>{fileName} · {dims.w} × {dims.h} px</p>
              </div>
            )}
            <label style={{ display: "block", fontSize: 13, fontWeight: 700, margin: "16px 0 6px" }}>{t("uploadLicenseLabel")}</label>
            <select
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 }}
            >
              {LICENSES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <button
              onClick={() => void submit()}
              disabled={busy}
              style={{ marginTop: 16, padding: "12px 20px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer" }}
            >
              {busy ? t("uploadUploading") : t("submit")}
            </button>
          </>
        )}
        {error && <p style={{ marginTop: 12, fontSize: 14, color: "#b91c1c" }}>{error}</p>}
        {msg && <p style={{ marginTop: 12, fontSize: 14 }}>{msg}</p>}
        {done && leader && (
          <p style={{ marginTop: 12, fontSize: 14 }}>
            <Link href={`/leader/${leader.slug}`} style={{ color: "#2563eb", textDecoration: "none" }}>
              {t("uploadViewLeader").replace("{name}", leaderName(leader, lang))}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export default function UploadPortraitPage() {
  return (
    <Suspense>
      <UploadPortraitInner />
    </Suspense>
  );
}
