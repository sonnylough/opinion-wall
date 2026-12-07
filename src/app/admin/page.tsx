// Opinion Wall — owner admin backend (Li, 2026-12-07).
// One in-site admin page for manual review: portrait suggestions AND
// figure nominations. Each item has Approve / Reject, and rejecting
// requires a reason, stored as review_note on the row (migration 0010
// added it to portrait_suggestions; figure_nominations already had it
// and review_nomination already stores it).
// Approving a portrait publishes it (+10 points to the suggester);
// approving a nomination awards +20 points and counts toward the
// 5-valid-nominations Certified Contributor rule.
// Access: owner only — the list RPCs enforce it server-side
// (accounts.is_owner), and the page also gates on user.isOwner.
// The lists need migration 0010 run in the Supabase SQL Editor first;
// until then the page explains that instead of failing silently.
// /review-portraits now redirects here.

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp, leaderName } from "@/lib/store";
import { LEADERS } from "@/data/leaders";
import {
  listPortraitSuggestions,
  approvePortrait,
  revokePortrait,
  reviewPortrait,
  listNominations,
  reviewNomination,
  type PortraitSuggestion,
  type Nomination,
} from "@/lib/supabase";

type Tab = "portraits" | "nominations";
type Status = "pending" | "approved" | "rejected";

function photoSrc(photoFile: string): string {
  if (photoFile.startsWith("http")) return photoFile;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=400`;
}

function ReasonBox({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  const { t } = useApp();
  return (
    <label style={{ display: "block", marginTop: 12 }}>
      <span style={{ fontSize: 13, fontWeight: 700 }}>{t("adminRejectReason")}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={t("adminRejectReasonPlaceholder")}
        rows={2}
        style={{
          display: "block", width: "100%", marginTop: 6, padding: "8px 10px",
          border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, resize: "vertical",
        }}
      />
    </label>
  );
}

function PortraitCard({ s, onDone }: { s: PortraitSuggestion; onDone: (msg: string) => void }) {
  const { t, lang } = useApp();
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const leader = LEADERS.find((l) => l.slug === s.leader_slug);

  const decide = async (approve: boolean) => {
    if (!approve && !note.trim()) { onDone(t("adminRejectReasonRequired")); return; }
    setBusy(true);
    const res = await approvePortrait(s.id, approve, note.trim() || null);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(approve ? t("reviewApprovedLive") : t("reviewRejectedMsg"));
  };

  const doRevoke = async () => {
    setBusy(true);
    const res = await revokePortrait(s.leader_slug);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(t("reviewRevokedMsg"));
  };

  const doAiCheck = async () => {
    setAi("…");
    const r = await reviewPortrait(photoSrc(s.photo_file), s.leader_name_en);
    if (r.unavailable) { setAi(t("reviewAiUnavailable")); return; }
    if (r.pass) { setAi(t("reviewAiPass")); return; }
    setAi(`${t("reviewAiFail")} ${(r.reasons || []).join(" ")}`);
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, display: "flex", gap: 16, flexWrap: "wrap" }}>
      <img
        src={photoSrc(s.photo_file)}
        alt={s.leader_name_en}
        style={{ width: 120, height: 160, objectFit: "cover", borderRadius: 8, background: "#f3f4f6" }}
      />
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>
          {leader ? (
            <Link href={`/leader/${leader.slug}`} style={{ color: "#10233f", textDecoration: "none" }}>
              {leaderName(leader, lang)}
            </Link>
          ) : (
            s.leader_name_en
          )}
        </div>
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4, lineHeight: 1.6 }}>
          {s.license}
          {" · "}
          @{s.suggested_by_name || "?"}
          {" · "}
          {new Date(s.created_at).toLocaleDateString()}
        </div>
        <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4, wordBreak: "break-all" }}>{s.photo_file}</div>
        {s.review_note && (
          <div style={{ fontSize: 13, marginTop: 8, background: "#fef3c7", borderRadius: 8, padding: "8px 10px" }}>
            {t("adminRejectReason")}: {s.review_note}
          </div>
        )}
        {ai && <div style={{ fontSize: 13, marginTop: 8, background: "#f3f4f6", borderRadius: 8, padding: "8px 10px" }}>{ai}</div>}
        {s.status === "pending" && (
          <>
            <ReasonBox value={note} onChange={setNote} disabled={busy} />
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              <button
                onClick={() => void doAiCheck()}
                disabled={busy}
                style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
              >
                {t("reviewAiCheck")}
              </button>
              <button
                onClick={() => void decide(true)}
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {t("reviewApprove")}
              </button>
              <button
                onClick={() => void decide(false)}
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#b91c1c", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {t("reviewReject")}
              </button>
            </div>
          </>
        )}
        {s.status === "approved" && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => void doRevoke()}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {t("reviewRevoke")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function NominationCard({ n, onDone }: { n: Nomination; onDone: (msg: string) => void }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const decide = async (approve: boolean) => {
    if (!approve && !note.trim()) { onDone(t("adminRejectReasonRequired")); return; }
    setBusy(true);
    const res = await reviewNomination(n.id, approve, note.trim() || null);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(approve ? t("reviewApproved") : t("reviewRejectedMsg"));
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 16 }}>
        {n.wiki_url ? (
          <a href={n.wiki_url} target="_blank" rel="noreferrer" style={{ color: "#10233f", textDecoration: "none" }}>
            {n.name}
          </a>
        ) : (
          n.name
        )}
      </div>
      <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4, lineHeight: 1.6 }}>
        {n.wikidata_id || "?"}
        {" · "}
        @{n.submitter_name || "?"}
        {" · "}
        {new Date(n.created_at).toLocaleDateString()}
      </div>
      {n.wiki_url && (
        <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4, wordBreak: "break-all" }}>{n.wiki_url}</div>
      )}
      {n.review_note && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#fef3c7", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminRejectReason")}: {n.review_note}
        </div>
      )}
      {n.status === "pending" && (
        <>
          <ReasonBox value={note} onChange={setNote} disabled={busy} />
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => void decide(true)}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {t("reviewApprove")}
            </button>
            <button
              onClick={() => void decide(false)}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#b91c1c", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {t("reviewReject")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { t, user } = useApp();
  const [tab, setTab] = useState<Tab>("portraits");
  const [status, setStatus] = useState<Status>("pending");
  const [portraits, setPortraits] = useState<PortraitSuggestion[]>([]);
  const [nominations, setNominations] = useState<Nomination[]>([]);
  const [msg, setMsg] = useState("");
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (tb: Tab, st: Status) => {
    setLoading(true);
    setMsg("");
    setNeedsMigration(false);
    const res = tb === "portraits" ? await listPortraitSuggestions(st) : await listNominations(st);
    setLoading(false);
    if (!res.ok) {
      if (/list_portrait_suggestions|list_figure_nominations|does not exist|PGRST202/i.test(res.error)) setNeedsMigration(true);
      else setMsg(res.error);
      if (tb === "portraits") setPortraits([]); else setNominations([]);
      return;
    }
    const d = res.data as unknown;
    if (Array.isArray(d)) {
      if (tb === "portraits") setPortraits(d as PortraitSuggestion[]);
      else setNominations(d as Nomination[]);
      return;
    }
    if (d && typeof d === "object" && "error" in (d as Record<string, unknown>)) {
      setMsg(String((d as Record<string, unknown>).error));
      if (tb === "portraits") setPortraits([]); else setNominations([]);
      return;
    }
    if (tb === "portraits") setPortraits([]); else setNominations([]);
  }, []);

  useEffect(() => {
    if (user?.isOwner) void load(tab, status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, status, user?.isOwner]);

  const onDone = (m: string) => {
    setMsg(m);
    void load(tab, status);
  };

  const items = tab === "portraits" ? portraits : nominations;

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        <Link href="/" style={{ color: "#6b7280", textDecoration: "none" }}>{t("home")}</Link>
        {" › "}{t("admin")}
      </div>
      <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: "#10233f", fontSize: 28, margin: "0 0 16px" }}>
        {t("admin")}
      </h1>
      {!user && (
        <div style={{ background: "#f3f4f6", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <p style={{ fontSize: 14, color: "#374151", margin: "0 0 12px" }}>{t("submitLoginOnly")}</p>
          <Link href="/login" style={{ display: "inline-block", padding: "10px 22px", borderRadius: 999, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>{t("logInSignUp")}</Link>
        </div>
      )}
      {user && !user.isOwner && <p style={{ fontSize: 14 }}>{t("reviewOnlyOwner")}</p>}
      {user?.isOwner && (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {(["portraits", "nominations"] as const).map((tb) => (
              <button
                key={tb}
                onClick={() => setTab(tb)}
                aria-pressed={tab === tb}
                style={{
                  padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontSize: 14, fontWeight: tab === tb ? 700 : 400,
                  border: "none", background: tab === tb ? "#111827" : "#f3f4f6", color: tab === tb ? "#fff" : "#111827",
                }}
              >
                {tb === "portraits" ? t("adminPortraits") : t("adminNominations")}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
            {(["pending", "approved", "rejected"] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatus(st)}
                aria-pressed={status === st}
                style={{
                  padding: "6px 14px", borderRadius: 999, cursor: "pointer", fontSize: 13, fontWeight: status === st ? 700 : 400,
                  border: "none", background: status === st ? "#111827" : "#f3f4f6", color: status === st ? "#fff" : "#111827",
                }}
              >
                {st === "pending" ? t("reviewPending") : st === "approved" ? t("reviewApproved") : t("reviewRejected")}
              </button>
            ))}
          </div>
          {needsMigration && (
            <p style={{ fontSize: 14, background: "#fef3c7", borderRadius: 8, padding: 12, lineHeight: 1.6 }}>
              {t("adminMigrationNeeded")}
            </p>
          )}
          {msg && <p style={{ fontSize: 14 }}>{msg}</p>}
          {loading && <p style={{ fontSize: 14, color: "#6b7280" }}>…</p>}
          {!loading && !needsMigration && items.length === 0 && !msg && (
            <p style={{ fontSize: 14, color: "#6b7280" }}>{t("reviewEmpty")}</p>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {tab === "portraits"
              ? portraits.map((s) => <PortraitCard key={s.id} s={s} onDone={onDone} />)
              : nominations.map((n) => <NominationCard key={n.id} n={n} onDone={onDone} />)}
          </div>
        </>
      )}
    </div>
  );
}
