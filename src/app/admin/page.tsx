// Opinion Wall — owner admin review platform (Li, 2026-12-07).
// The real backend review platform at /admin:
//   * Portraits + Nominations queues — ONE unified list per queue with
//     an All filter (default), Pending / Approved / Rejected with
//     counts, a search box (name / QID), and a status badge on EVERY
//     card, so a reviewed item can never "disappear" the way an
//     approved nomination did on 2026-12-07 (it had left Pending and
//     the owner could not find it). Approve / Reject with a required
//     rejection reason, stored as review_note. Approving a portrait
//     publishes it (+10 points); approving a nomination awards +20
//     points and counts toward the 5-valid-nominations Certified
//     Contributor rule.
//   * Approve-and-add (Li, 2026-12-07 — extreme convenience): the
//     nomination Approve button now adds the figure to the directory
//     in the SAME transaction (migration 0012
//     approve_nomination_and_add), with the country / role / Chinese
//     name pre-filled from Wikidata and shown on the card as
//     "Will add: …". The old approve-without-adding gap (Wang Xinwei)
//     is closed. A "Add figure" form at the top of the Nominations
//     tab adds a figure straight from a Wikipedia link or name, with
//     the same Wikidata auto-fill. No git / seed / SQL for the owner.
//   * Auto-review (Li, 2026-12-07): clear nominations are approved
//     and added automatically by the auto-review-nomination Edge
//     Function; anything ambiguous stays pending with an auto_note
//     explaining why, for the owner to decide. Portraits are
//     auto-approved by review-portrait when the AI + dimension gates
//     pass. The owner is only the fallback.
//   * Activity — every admin action (approvals, adds, removals,
//     report resolutions, auto-reviews) is logged to admin_activity
//     (migration 0012) and listed newest-first here.
//   * Reviews — ONE unified queue (migration 0013): recently collapsed
//     posts (with an owner-only Un-collapse button that overturns an
//     AI collapse), pending nominations, pending portraits, and open
//     reports, each newest-first. The collapse list comes from
//     list_collapsed_reasons; every collapse / block / mismatch /
//     hide / ban is logged to admin_activity, so each decision has an
//     audit trail (AI or human, and the reason).
//   * Reports — community reports on posts, grouped per post, with
//     Hide post / Dismiss actions (migration 0011). Hiding records
//     one 'B' violation against the post's AUTHOR and applies the
//     3-strike auto-ban rule.
//   * Bans — banned devices + revoked accounts, with Unban actions
//     (existing unban_device / unban_account RPCs).
//   * Stats row — pending portraits, pending nominations, open
//     reports, banned devices.
// Access: owner only — the list RPCs enforce it server-side
// (accounts.is_owner), and the page also gates on user.isOwner.
// The queue lists need migration 0010, the reports/bans lists need
// migration 0011, the add-leader / activity RPCs need migration 0012,
// all run in the Supabase SQL Editor first; until then the page
// explains that instead of failing silently.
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
  approveNominationAndAdd,
  addLeader,
  listReports,
  resolveReport,
  listBannedDevices,
  listRevokedAccounts,
  unbanDevice,
  unbanAccount,
  listActivity,
  listCollapsedReasons,
  setReasonCollapsed,
  type PortraitSuggestion,
  type Nomination,
  type ReportItem,
  type BannedDevice,
  type RevokedAccount,
  type ActivityItem,
  type CollapsedReason,
} from "@/lib/supabase";
import { resolveFigureDetails, resolveInputToQid, slugify, type FigureDetails } from "@/lib/wikidata";

type Tab = "portraits" | "nominations" | "reports" | "bans" | "activity" | "reviews";
type StatusFilter = "all" | "pending" | "approved" | "rejected";

function photoSrc(photoFile: string): string {
  if (photoFile.startsWith("http")) return photoFile;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=400`;
}

/** Colored status pill — shown on every queue card so an item's state
 * is always visible, whatever filter is active. */
function StatusBadge({ status }: { status: string }) {
  const { t } = useApp();
  const label =
    status === "pending" ? t("reviewPending") : status === "approved" ? t("reviewApproved") : t("reviewRejected");
  const bg = status === "pending" ? "#fef3c7" : status === "approved" ? "#dcfce7" : "#fee2e2";
  const fg = status === "pending" ? "#92400e" : status === "approved" ? "#15803d" : "#b91c1c";
  return (
    <span
      style={{
        display: "inline-block", padding: "2px 10px", borderRadius: 999,
        background: bg, color: fg, fontSize: 12, fontWeight: 700,
      }}
    >
      {label}
    </span>
  );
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
  // Local revoked flag (Li, 2026-12-07): the suggestion row stays
  // 'approved' after a revoke by design, so without this the card
  // looks unchanged and the click looks like nothing happened.
  const [revoked, setRevoked] = useState(false);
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
    setRevoked(true);
    onDone(t("reviewRevokedMsg"));
  };

  const doAiCheck = async () => {
    setAi("…");
    // Pass the suggestion id: when the AI + dimension gates pass,
    // review-portrait auto-approves the portrait on the spot (Li,
    // 2026-12-07) — no separate Approve click needed. On fail /
    // uncertain / unavailable it stays pending for manual review.
    const r = await reviewPortrait(photoSrc(s.photo_file), s.leader_name_en, s.id);
    if (r.unavailable) { setAi(t("reviewAiUnavailable")); return; }
    if (r.auto_approved) { onDone(`${t("adminAutoApproved")} — ${t("reviewApprovedLive")}`); return; }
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
        <div style={{ marginTop: 6 }}>
          <StatusBadge status={s.status} />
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
        {s.status === "approved" && !revoked && (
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
        {s.status === "approved" && revoked && (
          <div style={{ fontSize: 13, marginTop: 12, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>
            {t("reviewRevokedMsg")}
          </div>
        )}
      </div>
    </div>
  );
}

function NominationCard({ n, onDone }: { n: Nomination; onDone: (msg: string) => void }) {
  const { t, loadDbLeaders } = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [details, setDetails] = useState<FigureDetails | null>(null);
  const [detailsError, setDetailsError] = useState("");
  const [err, setErr] = useState("");
  const [addedSlug, setAddedSlug] = useState("");

  // Wikidata-derived fields for the approve-and-add preview (Li,
  // 2026-12-07): country / role / Chinese name, so Approve adds the
  // figure to the directory in one step instead of only awarding
  // points. Loaded per card, only when the nomination has a QID.
  useEffect(() => {
    if (!n.wikidata_id) return;
    let alive = true;
    void resolveFigureDetails(n.wikidata_id).then((res) => {
      if (!alive) return;
      if (res.data) setDetails(res.data);
      else setDetailsError(res.error || "");
    });
    return () => { alive = false; };
  }, [n.wikidata_id]);

  const reject = async () => {
    if (!note.trim()) { onDone(t("adminRejectReasonRequired")); return; }
    setBusy(true);
    const res = await reviewNomination(n.id, false, note.trim());
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) { setErr(res.data.error); return; }
    onDone(t("reviewRejectedMsg"));
  };

  // Approve AND add to the directory in one transaction (migration
  // 0012 approve_nomination_and_add): the +20 points and
  // certification still apply, and the figure is live immediately —
  // the old approve-without-adding gap (Wang Xinwei, 2026-12-07) is
  // closed. Slug comes from the English name; the Chinese name comes
  // from Wikidata only, never from pinyin (ENG->CHN rule).
  const approveAndAdd = async () => {
    setErr("");
    if (!details) {
      setErr(detailsError || "Wikidata details are still loading — try again in a moment.");
      return;
    }
    if (!details.isHuman) {
      setErr("Wikidata says this is not a person — please reject with a reason.");
      return;
    }
    if (!details.country || !details.roleEn) {
      setErr("Wikidata could not determine this figure's country or role — please reject with a reason, or add them from the Add figure form.");
      return;
    }
    setBusy(true);
    const res = await approveNominationAndAdd({
      nominationId: n.id,
      slug: slugify(details.nameEn || n.name),
      nameZh: details.nameZh || details.nameEn || n.name,
      countryCode: details.country.code,
      countryEn: details.country.en,
      countryZh: details.country.zh,
      continent: details.country.continent,
      roleEn: details.roleEn,
      roleZh: details.roleZh,
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) {
      // 'Already in the directory.' means this is a duplicate: the
      // owner should reject it as a duplicate instead.
      setErr(
        res.data.error === "Already in the directory."
          ? `${t("adminAlreadyInDirectory")} ${t("reviewReject")} — ${t("adminRejectReason")}`
          : res.data.error,
      );
      return;
    }
    const slug = res.data?.slug || slugify(details.nameEn || n.name);
    setAddedSlug(slug);
    void loadDbLeaders(); // refresh the merged roster so the new leader shows at once
    onDone(`${t("adminAddedLive")} ${details.nameEn || n.name}`);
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
      <div style={{ marginTop: 6 }}>
        <StatusBadge status={n.status} />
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
      {n.auto_note && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#eff6ff", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminNeedsHuman")}: {n.auto_note}
        </div>
      )}
      {details && details.country && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#f0fdf4", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminWillAdd")} {details.nameZh || details.nameEn}
          {" · "}
          {details.roleEn}
          {" · "}
          {details.country.en}
          {!details.nameZh && (
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>{t("adminNoZhName")}</div>
          )}
        </div>
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {addedSlug && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminAddedLive")}{" "}
          <Link href={`/leader/${addedSlug}`} style={{ color: "#15803d", fontWeight: 700 }}>
            {details?.nameEn || n.name}
          </Link>
        </div>
      )}
      {n.status === "pending" && (
        <>
          <ReasonBox value={note} onChange={setNote} disabled={busy} />
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => void approveAndAdd()}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {t("reviewApprove")}
            </button>
            <button
              onClick={() => void reject()}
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

/** Add a figure straight to the directory (Li, 2026-12-07 — extreme
 * convenience): paste a Wikipedia link / Wikidata link / name, Verify
 * fills everything from Wikidata (English + Chinese names, country,
 * role), then "Add to directory" inserts the leader into the DB —
 * no leaders.ts edit, no git, no seed, no SQL. The Chinese name
 * comes from Wikidata only, never from pinyin (ENG->CHN rule). */
function AddFigureForm({ onDone }: { onDone: (msg: string) => void }) {
  const { t, loadDbLeaders } = useApp();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<FigureDetails | null>(null);
  const [err, setErr] = useState("");
  const [addedSlug, setAddedSlug] = useState("");

  const verify = async () => {
    setErr("");
    setDetails(null);
    setAddedSlug("");
    if (value.trim().length < 2) { setErr("Enter a name or a Wikipedia link."); return; }
    setBusy(true);
    const found = await resolveInputToQid(value);
    if (!found.data) { setErr(found.error || "Verification failed."); setBusy(false); return; }
    const res = await resolveFigureDetails(found.data.qid);
    setBusy(false);
    if (!res.data) { setErr(res.error || "Verification failed."); return; }
    setDetails(res.data);
  };

  const add = async () => {
    setErr("");
    if (!details) return;
    if (!details.isHuman) {
      setErr("Wikidata says this is not a person — it cannot be added as a leader.");
      return;
    }
    if (!details.nameEn || !details.country || !details.roleEn) {
      setErr("Wikidata could not determine this figure's name, country or role — the figure cannot be added yet.");
      return;
    }
    setBusy(true);
    const res = await addLeader({
      slug: slugify(details.nameEn),
      nameEn: details.nameEn,
      nameZh: details.nameZh || details.nameEn,
      countryCode: details.country.code,
      countryEn: details.country.en,
      countryZh: details.country.zh,
      continent: details.country.continent,
      roleEn: details.roleEn,
      roleZh: details.roleZh,
      wikidataId: details.qid,
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) { setErr(res.data.error); return; }
    const slug = res.data?.slug || slugify(details.nameEn);
    setAddedSlug(slug);
    void loadDbLeaders(); // refresh the merged roster so the new leader shows at once
    onDone(`${t("adminAddedLive")} ${details.nameEn}`);
  };

  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{t("adminAddFigure")}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Name or https://en.wikipedia.org/wiki/…"
          style={{ flex: 1, minWidth: 220, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
        />
        <button
          onClick={() => void verify()}
          disabled={busy}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
        >
          {t("adminVerifyFigure")}
        </button>
      </div>
      {details && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#fff", borderRadius: 8, padding: "10px 12px", lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700 }}>{details.nameEn}{details.nameZh ? ` · ${details.nameZh}` : ""}</div>
          <div style={{ color: "#6b7280" }}>
            {details.roleEn}
            {details.country ? ` · ${details.country.en}` : " · ?"}
            {" · "}
            {details.qid}
          </div>
          {!details.isHuman && (
            <div style={{ color: "#b91c1c", marginTop: 4 }}>Wikidata says this is not a person — it cannot be added as a leader.</div>
          )}
          {!details.nameZh && (
            <div style={{ color: "#6b7280", marginTop: 4 }}>{t("adminNoZhName")}</div>
          )}
          {details.country && details.roleEn && details.isHuman && (
            <button
              onClick={() => void add()}
              disabled={busy}
              style={{ marginTop: 10, padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {t("adminAddToDirectory")}
            </button>
          )}
        </div>
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {addedSlug && details && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminAddedLive")}{" "}
          <Link href={`/leader/${addedSlug}`} style={{ color: "#15803d", fontWeight: 700 }}>
            {details.nameEn}
          </Link>
        </div>
      )}
    </div>
  );
}

/** One row of the Activity log (migration 0012): time, kind, summary,
 * and a link to the leader page when the row points at a leader. */
function ActivityRow({ a }: { a: ActivityItem }) {
  const { t } = useApp();
  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span
          style={{
            display: "inline-block", padding: "2px 10px", borderRadius: 999,
            background: a.actor === "auto" ? "#eff6ff" : "#f3f4f6",
            color: a.actor === "auto" ? "#1d4ed8" : "#374151",
            fontSize: 12, fontWeight: 700,
          }}
        >
          {a.actor === "auto" ? t("adminAutoApproved") : a.kind}
        </span>
        <span style={{ fontSize: 12, color: "#9ca3af" }}>{new Date(a.created_at).toLocaleString()}</span>
      </div>
      <div style={{ fontSize: 14, marginTop: 6, lineHeight: 1.6 }}>{a.summary}</div>
      {a.target_type === "leader" && a.target_slug && (
        <div style={{ fontSize: 13, marginTop: 4 }}>
          <Link href={`/leader/${a.target_slug}`} style={{ color: "#1d4ed8" }}>
            /leader/{a.target_slug}
          </Link>
        </div>
      )}
    </div>
  );
}

/** One collapsed post in the Reviews queue (migration 0013): leader,
 * stance, collapse label, text excerpt, and the owner's Un-collapse
 * button — the overturn for an AI collapse (set_reason_collapsed).
 * The decision is logged to admin_activity. */
function CollapsedReasonCard({ r, onDone }: { r: CollapsedReason; onDone: (msg: string) => void }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);

  const uncollapse = async () => {
    setBusy(true);
    const res = await setReasonCollapsed(r.id, false);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(`✓ ${t("adminUncollapse")}`);
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 16 }}>{r.stance === "positive" ? "👍" : "👎"}</span>
        {r.leader_slug ? (
          <Link href={`/leader/${r.leader_slug}`} style={{ color: "#10233f", textDecoration: "none", fontWeight: 700, fontSize: 16 }}>
            {r.leader_name_en || r.leader_slug}
          </Link>
        ) : (
          <span style={{ fontWeight: 700, fontSize: 16 }}>?</span>
        )}
        <span
          style={{
            display: "inline-block", padding: "2px 10px", borderRadius: 999,
            background: "#fef3c7", color: "#92400e", fontSize: 12, fontWeight: 700,
          }}
        >
          {r.collapse_label || "collapsed"}
        </span>
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: 10, background: "#f9fafb", borderRadius: 8, padding: "10px 12px" }}>
        {r.text}
      </div>
      <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>
        {new Date(r.created_at).toLocaleDateString()}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button
          onClick={() => void uncollapse()}
          disabled={busy}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
        >
          {t("adminUncollapse")}
        </button>
      </div>
    </div>
  );
}

function ReportCard({ r, onDone }: { r: ReportItem; onDone: (msg: string) => void }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);

  const resolve = async (action: "hide" | "dismiss") => {
    setBusy(true);
    const res = await resolveReport(r.reason_id, action);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(`✓ ${action === "hide" ? t("adminReportHide") : t("adminReportDismiss")}`);
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 16 }}>{r.stance === "positive" ? "👍" : "👎"}</span>
        {r.leader_slug ? (
          <Link href={`/leader/${r.leader_slug}`} style={{ color: "#10233f", textDecoration: "none", fontWeight: 700, fontSize: 16 }}>
            {r.leader_name_en || r.leader_slug}
          </Link>
        ) : (
          <span style={{ fontWeight: 700, fontSize: 16 }}>?</span>
        )}
        <span
          style={{
            display: "inline-block", padding: "2px 10px", borderRadius: 999,
            background: "#fee2e2", color: "#b91c1c", fontSize: 12, fontWeight: 700,
          }}
        >
          {t("adminReports")}: {r.report_count}
        </span>
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: 10, background: "#f9fafb", borderRadius: 8, padding: "10px 12px" }}>
        {r.post_text}
      </div>
      <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8, lineHeight: 1.6 }}>
        @{r.author_name || "?"}
        {" · "}
        {r.report_reasons || "—"}
        {" · "}
        {new Date(r.latest).toLocaleDateString()}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button
          onClick={() => void resolve("hide")}
          disabled={busy}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#b91c1c", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
        >
          {t("adminReportHide")}
        </button>
        <button
          onClick={() => void resolve("dismiss")}
          disabled={busy}
          style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
        >
          {t("adminReportDismiss")}
        </button>
      </div>
    </div>
  );
}

function BanDeviceRow({ d, onDone }: { d: BannedDevice; onDone: (msg: string) => void }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);

  const unban = async () => {
    setBusy(true);
    const res = await unbanDevice(d.device_hash);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(`✓ ${t("adminUnban")}`);
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>#{d.device_hash.slice(-6)}</div>
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 2 }}>
          {d.reason || "—"}
          {" · "}
          {new Date(d.created_at).toLocaleDateString()}
        </div>
      </div>
      <button
        onClick={() => void unban()}
        disabled={busy}
        style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
      >
        {t("adminUnban")}
      </button>
    </div>
  );
}

function RevokedAccountRow({ a, onDone }: { a: RevokedAccount; onDone: (msg: string) => void }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);

  const unban = async () => {
    setBusy(true);
    const res = await unbanAccount(a.id);
    setBusy(false);
    if (!res.ok) { onDone(res.error); return; }
    if (res.data?.error) { onDone(res.data.error); return; }
    onDone(`✓ ${t("adminUnban")}`);
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>@{a.display_name}</div>
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 2 }}>
          {a.email}
          {" · "}
          {new Date(a.created_at).toLocaleDateString()}
        </div>
      </div>
      <button
        onClick={() => void unban()}
        disabled={busy}
        style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 }}
      >
        {t("adminUnban")}
      </button>
    </div>
  );
}

/** Unwrap a list-RPC result: array on success, error string otherwise.
 * The RPC itself may return { error } (e.g. not the owner) inside data. */
function unwrapList<T>(res: { ok: boolean; data?: unknown; error?: string }): { items: T[]; error: string | null } {
  if (!res.ok) return { items: [], error: res.error ?? "Request failed." };
  const d = res.data as unknown;
  if (Array.isArray(d)) return { items: d as T[], error: null };
  if (d && typeof d === "object" && "error" in (d as Record<string, unknown>)) {
    return { items: [], error: String((d as Record<string, unknown>).error) };
  }
  return { items: [], error: null };
}

const MIGRATION_ERROR =
  /list_portrait_suggestions|list_figure_nominations|list_reports|list_banned_devices|list_revoked_accounts|list_activity|list_collapsed_reasons|does not exist|Could not find the function|PGRST202/i;

export default function AdminPage() {
  const { t, user, loadDbLeaders } = useApp();
  const [tab, setTab] = useState<Tab>("portraits");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [portraits, setPortraits] = useState<PortraitSuggestion[]>([]);
  const [nominations, setNominations] = useState<Nomination[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [bannedDevices, setBannedDevices] = useState<BannedDevice[]>([]);
  const [revokedAccounts, setRevokedAccounts] = useState<RevokedAccount[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [collapsedReasons, setCollapsedReasons] = useState<CollapsedReason[]>([]);
  const [msg, setMsg] = useState("");
  const [needsMigration, setNeedsMigration] = useState(false);
  const [needsMigration11, setNeedsMigration11] = useState(false);
  const [needsMigration13, setNeedsMigration13] = useState(false);
  const [loading, setLoading] = useState(false);

  // Load everything once for the owner: all three statuses of both
  // queues (so counts and the All filter are client-side and nothing
  // can hide in an unopened sub-tab), plus reports, bans, the
  // activity log (migration 0012) and the collapsed-posts list
  // (migration 0013, for the Reviews queue).
  const loadAll = useCallback(async () => {
    setLoading(true);
    setMsg("");
    setNeedsMigration(false);
    setNeedsMigration11(false);
    setNeedsMigration13(false);
    const [pp, pa, pr, np, na, nr, rep, bd, ra, act, col] = await Promise.all([
      listPortraitSuggestions("pending"),
      listPortraitSuggestions("approved"),
      listPortraitSuggestions("rejected"),
      listNominations("pending"),
      listNominations("approved"),
      listNominations("rejected"),
      listReports(),
      listBannedDevices(),
      listRevokedAccounts(),
      listActivity(),
      listCollapsedReasons(),
    ]);
    setLoading(false);
    const byNewest = <T extends { created_at: string }>(a: T, b: T) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    const queueResults = [pp, pa, pr, np, na, nr].map((r) => unwrapList(r));
    const platformResults = [rep, bd, ra, act].map((r) => unwrapList(r));
    const collapsedResult = unwrapList<CollapsedReason>(col);
    const queueMigration = queueResults.some((r) => r.error && MIGRATION_ERROR.test(r.error));
    const platformMigration = platformResults.some((r) => r.error && MIGRATION_ERROR.test(r.error));
    const collapsedMigration = collapsedResult.error ? MIGRATION_ERROR.test(collapsedResult.error) : false;
    if (queueMigration) setNeedsMigration(true);
    if (platformMigration) setNeedsMigration11(true);
    if (collapsedMigration) setNeedsMigration13(true);
    const firstError = [...queueResults, ...platformResults, collapsedResult].find((r) => r.error)?.error;
    if (firstError && !queueMigration && !platformMigration && !collapsedMigration) setMsg(firstError);
    setPortraits(
      [...(queueResults[0].items as PortraitSuggestion[]), ...(queueResults[1].items as PortraitSuggestion[]), ...(queueResults[2].items as PortraitSuggestion[])].sort(byNewest),
    );
    setNominations(
      [...(queueResults[3].items as Nomination[]), ...(queueResults[4].items as Nomination[]), ...(queueResults[5].items as Nomination[])].sort(byNewest),
    );
    setReports(platformResults[0].items as ReportItem[]);
    setBannedDevices(platformResults[1].items as BannedDevice[]);
    setRevokedAccounts(platformResults[2].items as RevokedAccount[]);
    setActivity(platformResults[3].items as ActivityItem[]);
    setCollapsedReasons(collapsedResult.items);
  }, []);

  useEffect(() => {
    if (user?.isOwner) void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.isOwner]);

  const onDone = (m: string) => {
    // Reload first, THEN show the message: loadAll() clears the message
    // at its start, so setting it before the reload wiped the feedback
    // and a revoke looked like nothing happened (Li, 2026-12-07).
    void loadAll().then(() => setMsg(m));
    // An approve-and-add / direct add changes the DB roster: refresh
    // the merged roster too, so the new leader shows everywhere at once.
    void loadDbLeaders();
  };

  const pendingPortraits = portraits.filter((s) => s.status === "pending").length;
  const pendingNominations = nominations.filter((n) => n.status === "pending").length;

  const q = query.trim().toLowerCase();
  const visiblePortraits = portraits
    .filter((s) => status === "all" || s.status === status)
    .filter((s) => !q || s.leader_name_en.toLowerCase().includes(q) || s.leader_slug.toLowerCase().includes(q));
  const visibleNominations = nominations
    .filter((n) => status === "all" || n.status === status)
    .filter((n) => !q || n.name.toLowerCase().includes(q) || (n.wikidata_id || "").toLowerCase().includes(q));

  const countBy = (items: { status: string }[], st: StatusFilter) =>
    st === "all" ? items.length : items.filter((i) => i.status === st).length;
  const queueItems = tab === "portraits" ? portraits : nominations;

  const tabLabel = (tb: Tab) =>
    tb === "portraits" ? t("adminPortraits") : tb === "nominations" ? t("adminNominations") : tb === "reports" ? t("adminReports") : tb === "bans" ? t("adminBans") : tb === "reviews" ? t("adminReviews") : t("adminActivity");
  const statusLabel = (st: StatusFilter) =>
    st === "all" ? t("adminAll") : st === "pending" ? t("reviewPending") : st === "approved" ? t("reviewApproved") : t("reviewRejected");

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
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            {[
              { label: `${t("reviewPending")} · ${t("adminPortraits")}`, value: pendingPortraits },
              { label: `${t("reviewPending")} · ${t("adminNominations")}`, value: pendingNominations },
              { label: t("adminReports"), value: reports.length },
              { label: t("adminCollapsedReasons"), value: collapsedReasons.length },
              { label: t("adminBannedDevices"), value: bannedDevices.length },
            ].map((s) => (
              <div key={s.label} style={{ flex: 1, minWidth: 120, background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: "10px 12px" }}>
                <div style={{ fontSize: 24, fontWeight: 700, color: "#10233f", lineHeight: 1.2 }}>{s.value}</div>
                <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            {(["portraits", "nominations", "reports", "bans", "activity", "reviews"] as const).map((tb) => (
              <button
                key={tb}
                onClick={() => setTab(tb)}
                aria-pressed={tab === tb}
                style={{
                  padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontSize: 14, fontWeight: tab === tb ? 700 : 400,
                  border: "none", background: tab === tb ? "#111827" : "#f3f4f6", color: tab === tb ? "#fff" : "#111827",
                }}
              >
                {tabLabel(tb)}
              </button>
            ))}
          </div>
          {(tab === "portraits" || tab === "nominations") && (
            <>
              <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatus(st)}
                    aria-pressed={status === st}
                    style={{
                      padding: "6px 14px", borderRadius: 999, cursor: "pointer", fontSize: 13, fontWeight: status === st ? 700 : 400,
                      border: "none", background: status === st ? "#111827" : "#f3f4f6", color: status === st ? "#fff" : "#111827",
                    }}
                  >
                    {statusLabel(st)} ({countBy(queueItems, st)})
                  </button>
                ))}
              </div>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("adminSearch")}
                style={{
                  display: "block", width: "100%", boxSizing: "border-box", marginBottom: 16,
                  padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14,
                }}
              />
            </>
          )}
          {needsMigration && (
            <p style={{ fontSize: 14, background: "#fef3c7", borderRadius: 8, padding: 12, lineHeight: 1.6 }}>
              {t("adminMigrationNeeded")}
            </p>
          )}
          {needsMigration11 && (
            <p style={{ fontSize: 14, background: "#fef3c7", borderRadius: 8, padding: 12, lineHeight: 1.6 }}>
              {t("adminMigrationNeeded11")}
            </p>
          )}
          {needsMigration13 && (
            <p style={{ fontSize: 14, background: "#fef3c7", borderRadius: 8, padding: 12, lineHeight: 1.6 }}>
              {t("adminMigrationNeeded13")}
            </p>
          )}
          {msg && <p style={{ fontSize: 14 }}>{msg}</p>}
          {loading && <p style={{ fontSize: 14, color: "#6b7280" }}>…</p>}
          {(tab === "portraits" || tab === "nominations") && !loading && !needsMigration &&
            (tab === "portraits" ? visiblePortraits.length === 0 : visibleNominations.length === 0) && !msg && (
              <p style={{ fontSize: 14, color: "#6b7280" }}>{t("reviewEmpty")}</p>
            )}
          {tab === "reports" && !loading && !needsMigration11 && reports.length === 0 && !msg && (
            <p style={{ fontSize: 14, color: "#6b7280" }}>{t("adminNoReports")}</p>
          )}
          {tab === "bans" && !loading && !needsMigration11 && bannedDevices.length === 0 && revokedAccounts.length === 0 && !msg && (
            <p style={{ fontSize: 14, color: "#6b7280" }}>{t("adminNoBans")}</p>
          )}
          {tab === "activity" && !loading && !needsMigration11 && activity.length === 0 && !msg && (
            <p style={{ fontSize: 14, color: "#6b7280" }}>{t("reviewEmpty")}</p>
          )}
          {tab === "reviews" && !loading && !needsMigration13 && collapsedReasons.length === 0 && pendingNominations === 0 && pendingPortraits === 0 && reports.length === 0 && !msg && (
            <p style={{ fontSize: 14, color: "#6b7280" }}>{t("reviewEmpty")}</p>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {tab === "portraits" && visiblePortraits.map((s) => <PortraitCard key={s.id} s={s} onDone={onDone} />)}
            {tab === "nominations" && (
              <>
                <AddFigureForm onDone={onDone} />
                {visibleNominations.map((n) => <NominationCard key={n.id} n={n} onDone={onDone} />)}
              </>
            )}
            {tab === "reports" && reports.map((r) => <ReportCard key={r.reason_id} r={r} onDone={onDone} />)}
            {tab === "activity" && activity.map((a) => <ActivityRow key={a.id} a={a} />)}
            {tab === "reviews" && (
              <>
                {collapsedReasons.length > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminCollapsedReasons")} ({collapsedReasons.length})</h2>
                    {collapsedReasons.map((r) => <CollapsedReasonCard key={r.id} r={r} onDone={onDone} />)}
                  </>
                )}
                {pendingNominations > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminNominations")} — {t("reviewPending")} ({pendingNominations})</h2>
                    {nominations.filter((n) => n.status === "pending").map((n) => <NominationCard key={n.id} n={n} onDone={onDone} />)}
                  </>
                )}
                {pendingPortraits > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminPortraits")} — {t("reviewPending")} ({pendingPortraits})</h2>
                    {portraits.filter((s) => s.status === "pending").map((s) => <PortraitCard key={s.id} s={s} onDone={onDone} />)}
                  </>
                )}
                {reports.length > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminReports")} ({reports.length})</h2>
                    {reports.map((r) => <ReportCard key={r.reason_id} r={r} onDone={onDone} />)}
                  </>
                )}
              </>
            )}
            {tab === "bans" && (
              <>
                {bannedDevices.length > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminBannedDevices")}</h2>
                    {bannedDevices.map((d) => <BanDeviceRow key={d.device_hash} d={d} onDone={onDone} />)}
                  </>
                )}
                {revokedAccounts.length > 0 && (
                  <>
                    <h2 style={{ fontSize: 16, fontWeight: 700, color: "#10233f", margin: "8px 0 0" }}>{t("adminRevokedAccounts")}</h2>
                    {revokedAccounts.map((a) => <RevokedAccountRow key={a.id} a={a} onDone={onDone} />)}
                  </>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
