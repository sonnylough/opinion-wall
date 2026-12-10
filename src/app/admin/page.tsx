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
//     list_collapsed_reasons; every collapse / block / hide / ban is
//     logged to admin_activity, so each decision has an audit trail (AI
//     or human, and the reason).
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
// the role-edit RPC needs migration 0019,
// all run in the Supabase SQL Editor first; until then the page
// explains that instead of failing silently.
// /review-portraits now redirects here.

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp, leaderName } from "@/lib/store";
import { LEADERS, type Leader } from "@/data/leaders";
import {
  listPortraitSuggestions,
  approvePortrait,
  revokePortrait,
  setUnderlight,
  listUsers,
  adminSetUser,
  adminSetLeaderRole,
  adminSetLeaderName,
  adminSetLeaderPhoto,
  type AdminUser,
  translateRole,
  supabase,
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
import { getDeviceHash } from "@/lib/device";
import LevelBadge from "@/components/LevelBadge";
import StanceIcon from "@/components/StanceIcon";

type Tab = "portraits" | "nominations" | "reports" | "bans" | "activity" | "reviews" | "underlight" | "users";
type StatusFilter = "all" | "pending" | "approved" | "rejected";

function photoSrc(photoFile: string): string {
  if (photoFile.startsWith("http")) return photoFile;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photoFile)}?width=400`;
}

/** Distinct roster countries for the owner override dropdown (Li,
 * 2026-12-07 — sparse figures like Yao Huaming have no P27, so the
 * owner picks the country instead of the system guessing it). */
const ROSTER_COUNTRIES: { code: string; en: string; zh: string; continent: string }[] = (() => {
  const seen = new Map<string, { code: string; en: string; zh: string; continent: string }>();
  for (const l of LEADERS) {
    if (!seen.has(l.countryCode)) {
      seen.set(l.countryCode, { code: l.countryCode, en: l.countryEn, zh: l.countryZh, continent: l.continent });
    }
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
})();

/** Owner-only editable fields for a sparse figure: English name,
 * country and English role. Shown when Wikidata is missing any of
 * them (or has no P31 type info). The owner types what he knows —
 * e.g. "Yao Huaming", China PR, "Mayor of Dalian" — the system never
 * invents an English name or a country from a Chinese name. */
function OwnerFigureFields({
  nameEn,
  setNameEn,
  countryCode,
  setCountryCode,
  roleEn,
  setRoleEn,
  disabled,
}: {
  nameEn: string;
  setNameEn: (v: string) => void;
  countryCode: string;
  setCountryCode: (v: string) => void;
  roleEn: string;
  setRoleEn: (v: string) => void;
  disabled: boolean;
}) {
  const { t } = useApp();
  return (
    <div style={{ marginTop: 10, background: "#fffbeb", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 13, color: "#92400e" }}>{t("adminSparseNote")}</div>
      <label style={{ fontSize: 13, fontWeight: 700 }}>
        {t("adminEnglishName")}
        <input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          disabled={disabled}
          placeholder="Yao Huaming"
          style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontWeight: 400 }}
        />
      </label>
      <label style={{ fontSize: 13, fontWeight: 700 }}>
        {t("adminCountry")}
        <select
          value={countryCode}
          onChange={(e) => setCountryCode(e.target.value)}
          disabled={disabled}
          style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontWeight: 400 }}
        >
          <option value="">—</option>
          {ROSTER_COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.en}
            </option>
          ))}
        </select>
      </label>
      <label style={{ fontSize: 13, fontWeight: 700 }}>
        {t("adminRole")}
        <input
          value={roleEn}
          onChange={(e) => setRoleEn(e.target.value)}
          disabled={disabled}
          placeholder="Mayor of Dalian"
          style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontWeight: 400 }}
        />
      </label>
    </div>
  );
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
  const { t, loadDbLeaders, allLeaders } = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [details, setDetails] = useState<FigureDetails | null>(null);
  const [detailsError, setDetailsError] = useState("");
  const [err, setErr] = useState("");
  const [addedSlug, setAddedSlug] = useState("");
  // Owner overrides for sparse figures (Li, 2026-12-07 — Yao
  // Huaming): pre-filled from Wikidata when present, editable when
  // missing. Synced once when details load; the owner's edits win.
  // Declared BEFORE leaderMissing below: the derived-slug check
  // reads ovNameEn, and a const read before its declaration throws
  // a ReferenceError that crashes the whole Nominations tab.
  const [ovNameEn, setOvNameEn] = useState("");
  const [ovCountry, setOvCountry] = useState("");
  const [ovRoleEn, setOvRoleEn] = useState("");
  const [ovSynced, setOvSynced] = useState(false);
  // Approved but no leader row (Li, 2026-12-09 — Steve Chan): the
  // nomination shows Approved, yet the directory has no leader for
  // it, so search and the role/name forms say "not found". Detect it
  // by derived slug (Leader carries no wikidata id client-side) and
  // offer a one-click repair below. Defensive: a nomination with a
  // blank name, or a roster that has not loaded yet, must never
  // crash the whole Nominations tab.
  const leaderMissing =
    n.status === "approved" &&
    Array.isArray(allLeaders) &&
    !allLeaders.some(
      (l) => l.slug === slugify(ovNameEn.trim() || details?.nameEn || n.name || ""),
    );
  useEffect(() => {
    if (!details || ovSynced) return;
    setOvNameEn(details.nameEn || "");
    setOvCountry(details.country?.code || "");
    setOvRoleEn(details.roleEn || "");
    setOvSynced(true);
    // Bio auto-translation (Li, 2026-12-07): a non-English figure
    // whose role has no English version yet gets its role translated
    // to English by the system — the owner still sees it in the
    // editable field and can correct it before approving. Only fills
    // the field if it is still empty when the translation lands.
    if (!details.roleEn && details.roleZh && n.wikidata_id) {
      void translateRole(n.wikidata_id, details.roleZh, "zh-CN", "en").then((res) => {
        if (res.ok && res.data?.text) {
          setOvRoleEn((cur) => (cur.trim() ? cur : res.data!.text!));
        }
      });
    }
  }, [details, ovSynced]);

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
    // Only a PRESENT P31 without Q5 proves "not a person". A missing
    // P31 (sparse item) is unknown — the owner confirms it by
    // approving, after checking the linked Wikipedia article.
    if (details.p31Present && !details.isHuman) {
      setErr("Wikidata says this is not a person — please reject with a reason.");
      return;
    }
    const nameEn = ovNameEn.trim();
    const country = ROSTER_COUNTRIES.find((c) => c.code === ovCountry) || null;
    const roleEn = ovRoleEn.trim();
    if (!nameEn || !country || !roleEn) {
      setErr(t("adminFillMissing"));
      return;
    }
    const slug = slugify(nameEn);
    if (slug === "figure") {
      setErr(t("adminSlugNeedsLatin"));
      return;
    }
    setBusy(true);
    const res = await approveNominationAndAdd({
      nominationId: n.id,
      slug,
      nameEn,
      nameZh: details.nameZh || n.name,
      countryCode: country.code,
      countryEn: country.en,
      countryZh: country.zh,
      continent: country.continent,
      roleEn,
      roleZh: details.roleZh || roleEn,
      photoUrl: details.photoFile,
      photoLicense: details.photoFile ? "Wikimedia Commons" : null,
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) {
      // 'Already in the directory.' means this is a duplicate: the
      // owner should reject it as a duplicate instead.
      setErr(
        res.data.error === "Already in the directory."
          ? `${t("adminAlreadyInDirectory")} ${t("reviewReject")} — ${t("adminRejectReason")}`
          : /Could not find the function|PGRST202|approve_nomination_and_add/i.test(res.data.error)
            ? "Run migration 0021 first — execute supabase/migrations/0021-leader-photo-p18.sql in the Supabase SQL Editor, then reload this page."
            : res.data.error,
      );
      return;
    }
    const added = res.data?.slug || slug;
    setAddedSlug(added);
    void loadDbLeaders(); // refresh the merged roster so the new leader shows at once
    onDone(`${t("adminAddedLive")} ${nameEn}`);
  };

  // Repair an approved nomination whose leader row is missing
  // (Steve Chan, 2026-12-09): add the leader directly with the same
  // fields Approve uses. The nomination stays Approved; only the
  // missing directory row is created, so search and the role/name
  // forms can find the person afterwards.
  const reAdd = async () => {
    setErr("");
    if (!details) {
      setErr(detailsError || "Wikidata details are still loading — try again in a moment.");
      return;
    }
    const nameEn = ovNameEn.trim();
    const country = ROSTER_COUNTRIES.find((c) => c.code === ovCountry) || null;
    const roleEn = ovRoleEn.trim();
    if (!nameEn || !country || !roleEn) {
      setErr(t("adminFillMissing"));
      return;
    }
    const slug = slugify(nameEn);
    if (slug === "figure") {
      setErr(t("adminSlugNeedsLatin"));
      return;
    }
    setBusy(true);
    const res = await addLeader({
      slug,
      nameEn,
      nameZh: details.nameZh || nameEn,
      countryCode: country.code,
      countryEn: country.en,
      countryZh: country.zh,
      continent: country.continent,
      roleEn,
      roleZh: details.roleZh || roleEn,
      wikidataId: n.wikidata_id,
      photoUrl: details.photoFile,
      photoLicense: details.photoFile ? "Wikimedia Commons" : null,
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) { setErr(res.data.error); return; }
    setAddedSlug(res.data?.slug || slug);
    void loadDbLeaders();
    onDone(`${t("adminAddedLive")} ${nameEn}`);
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
      {details && details.humanUnknown && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#fef3c7", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminSparseHumanUnknown")}
        </div>
      )}
      {details && (!details.nameEn || !details.country || !details.roleEn || details.humanUnknown) && (
        <OwnerFigureFields
          nameEn={ovNameEn}
          setNameEn={setOvNameEn}
          countryCode={ovCountry}
          setCountryCode={setOvCountry}
          roleEn={ovRoleEn}
          setRoleEn={setOvRoleEn}
          disabled={busy}
        />
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {addedSlug && (
        <div style={{ fontSize: 13, marginTop: 8, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>
          {t("adminAddedLive")}{" "}
          <Link href={`/leader/${addedSlug}`} style={{ color: "#15803d", fontWeight: 700 }}>
            {ovNameEn || details?.nameEn || n.name}
          </Link>
        </div>
      )}
      {n.status === "approved" && leaderMissing && (
        <>
          <div style={{ fontSize: 13, marginTop: 8, background: "#fef3c7", borderRadius: 8, padding: "8px 10px" }}>
            {t("adminApprovedNotInDirectory")}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => void reAdd()}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {t("adminAddToDirectory")}
            </button>
          </div>
        </>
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
  // Owner overrides for sparse figures — same fields as the
  // nomination card, pre-filled from Wikidata when present.
  const [ovNameEn, setOvNameEn] = useState("");
  const [ovCountry, setOvCountry] = useState("");
  const [ovRoleEn, setOvRoleEn] = useState("");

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
    setOvNameEn(res.data.nameEn || "");
    setOvCountry(res.data.country?.code || "");
    setOvRoleEn(res.data.roleEn || "");
    // Bio auto-translation (Li, 2026-12-07): same as the nomination
    // card — a missing English role is translated by the system from
    // the original-language role; the owner can correct it in the
    // field before adding. Only fills if still empty on arrival.
    if (!res.data.roleEn && res.data.roleZh) {
      void translateRole(found.data.qid, res.data.roleZh, "zh-CN", "en").then((r) => {
        if (r.ok && r.data?.text) {
          setOvRoleEn((cur) => (cur.trim() ? cur : r.data!.text!));
        }
      });
    }
  };

  const add = async () => {
    setErr("");
    if (!details) return;
    // Only a PRESENT P31 without Q5 proves "not a person".
    if (details.p31Present && !details.isHuman) {
      setErr("Wikidata says this is not a person — it cannot be added as a leader.");
      return;
    }
    const nameEn = ovNameEn.trim();
    const country = ROSTER_COUNTRIES.find((c) => c.code === ovCountry) || null;
    const roleEn = ovRoleEn.trim();
    if (!nameEn || !country || !roleEn) {
      setErr(t("adminFillMissing"));
      return;
    }
    const slug = slugify(nameEn);
    if (slug === "figure") {
      setErr(t("adminSlugNeedsLatin"));
      return;
    }
    setBusy(true);
    const res = await addLeader({
      slug,
      nameEn,
      nameZh: details.nameZh || nameEn,
      countryCode: country.code,
      countryEn: country.en,
      countryZh: country.zh,
      continent: country.continent,
      roleEn,
      roleZh: details.roleZh || roleEn,
      wikidataId: details.qid,
      photoUrl: details.photoFile,
      photoLicense: details.photoFile ? "Wikimedia Commons" : null,
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    if (res.data?.error) { setErr(res.data.error); return; }
    const added = res.data?.slug || slug;
    setAddedSlug(added);
    void loadDbLeaders(); // refresh the merged roster so the new leader shows at once
    onDone(`${t("adminAddedLive")} ${nameEn}`);
  };

  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{t("adminAddFigure")}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Name or Wikipedia link, any language…"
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
          <div style={{ fontWeight: 700 }}>{details.nameEn || details.nameZh || details.qid}{details.nameZh && details.nameEn ? ` · ${details.nameZh}` : ""}</div>
          <div style={{ color: "#6b7280" }}>
            {details.roleEn || "—"}
            {details.country ? ` · ${details.country.en}` : " · ?"}
            {" · "}
            {details.qid}
          </div>
          {details.p31Present && !details.isHuman && (
            <div style={{ color: "#b91c1c", marginTop: 4 }}>Wikidata says this is not a person — it cannot be added as a leader.</div>
          )}
          {details.humanUnknown && (
            <div style={{ color: "#92400e", marginTop: 4 }}>{t("adminSparseHumanUnknown")}</div>
          )}
          {!details.nameZh && (
            <div style={{ color: "#6b7280", marginTop: 4 }}>{t("adminNoZhName")}</div>
          )}
          {(!details.nameEn || !details.country || !details.roleEn || details.humanUnknown) && (
            <OwnerFigureFields
              nameEn={ovNameEn}
              setNameEn={setOvNameEn}
              countryCode={ovCountry}
              setCountryCode={setOvCountry}
              roleEn={ovRoleEn}
              setRoleEn={setOvRoleEn}
              disabled={busy}
            />
          )}
          {!(details.p31Present && !details.isHuman) && ovNameEn.trim() && ovCountry && ovRoleEn.trim() && (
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
            {ovNameEn || details.nameEn}
          </Link>
        </div>
      )}
    </div>
  );
}

/** Edit a leader's title/role (Li, 2026-12-08, migration 0019): the
 * owner fixes a wrong Wikidata-derived role (e.g. Huang Kunming came
 * in as "member of the Politburo" instead of "Party Secretary of
 * Guangdong") from /admin, without SQL. The RPC updates the DB role
 * and clears cached role translations for the slug; the roster merge
 * (store allLeaders) lets the DB role win, so the new title shows on
 * the homepage and the detail page at once. */
function EditRoleForm({ onDone }: { onDone: (msg: string) => void }) {
  const { t, allLeaders, loadDbLeaders } = useApp();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Leader | null>(null);
  const [roleEn, setRoleEn] = useState("");
  const [roleZh, setRoleZh] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");

  const matches = query.trim().length < 2 ? [] : allLeaders.filter((l) => {
    const q = query.trim().toLowerCase();
    return l.nameEn.toLowerCase().includes(q) || l.nameZh.includes(query.trim());
  }).slice(0, 8);

  const pick = (l: Leader) => {
    setSelected(l);
    setRoleEn(l.roleEn);
    setRoleZh(l.roleZh);
    setQuery(`${l.nameEn}${l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""}`);
    setErr("");
    setSaved("");
  };

  const save = async () => {
    setErr("");
    setSaved("");
    if (!selected) return;
    if (!roleEn.trim() || !roleZh.trim()) { setErr(t("adminFillMissing")); return; }
    setBusy(true);
    const res = await adminSetLeaderRole(selected.slug, roleEn.trim(), roleZh.trim());
    setBusy(false);
    if (!res.ok) {
      setErr(/Could not find the function|PGRST202|admin_set_leader_role/i.test(res.error) ? t("adminRoleNeedMigration") : res.error);
      return;
    }
    if (res.data?.error) { setErr(res.data.error); return; }
    if (res.data && res.data.changed === false) { setSaved(t("adminRoleUnchanged")); return; }
    void loadDbLeaders(); // refresh the merged roster so the new role shows at once
    setSaved(`${t("adminRoleUpdated")} ${roleEn.trim()} / ${roleZh.trim()}`);
    onDone(`${t("adminRoleUpdated")} ${selected.nameEn}: ${roleEn.trim()} / ${roleZh.trim()}`);
  };

  const isStatic = selected ? LEADERS.some((l) => l.slug === selected.slug) : false;

  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{t("adminEditRole")}</div>
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setSelected(null); setSaved(""); }}
        placeholder={t("adminEditRoleSearch")}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
      />
      {matches.length > 0 && !selected && (
        <div style={{ marginTop: 8, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
          {matches.map((l) => (
            <button
              key={l.slug}
              onClick={() => pick(l)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderBottom: "1px solid #f3f4f6", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {l.nameEn}{l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""} — {l.roleEn}
            </button>
          ))}
        </div>
      )}
      {query.trim().length >= 2 && matches.length === 0 && !selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminEditRoleNotFound")}</div>
      )}
      {selected && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>
            {selected.nameEn}{selected.nameZh && selected.nameZh !== selected.nameEn ? ` · ${selected.nameZh}` : ""} · {selected.countryEn}
          </div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t("adminRole")}</label>
          <input
            value={roleEn}
            onChange={(e) => setRoleEn(e.target.value)}
            disabled={busy}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, marginBottom: 8 }}
          />
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t("adminRoleZh")}</label>
          <input
            value={roleZh}
            onChange={(e) => setRoleZh(e.target.value)}
            disabled={busy}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
          />
          {isStatic && (
            <div style={{ fontSize: 13, color: "#92400e", marginTop: 8 }}>{t("adminRoleStaticNote")}</div>
          )}
          <button
            onClick={() => void save()}
            disabled={busy}
            style={{ marginTop: 10, padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
          >
            {t("adminEditRole")}
          </button>
        </div>
      )}
      {!selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminEditRolePick")}</div>
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {saved && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>{saved}</div>
      )}
    </div>
  );
}

/** Owner-only: edit a leader's Chinese name (migration 0020, Li,
 * 2026-12-09). Mirrors EditRoleForm: search by name, pick a leader,
 * type the correct Chinese name, save. The DB name_zh wins over the
 * static roster name (store.tsx allLeaders merge), so the fix shows
 * live; a future seed re-run would restore the roster name for
 * static-roster leaders (warned in the UI). */
function EditNameForm({ onDone }: { onDone: (msg: string) => void }) {
  const { t, allLeaders, loadDbLeaders } = useApp();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Leader | null>(null);
  const [nameZh, setNameZh] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");

  const matches = query.trim().length < 2 ? [] : allLeaders.filter((l) => {
    const q = query.trim().toLowerCase();
    return l.nameEn.toLowerCase().includes(q) || l.nameZh.includes(query.trim());
  }).slice(0, 8);

  const pick = (l: Leader) => {
    setSelected(l);
    setNameZh(l.nameZh);
    setQuery(`${l.nameEn}${l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""}`);
    setErr("");
    setSaved("");
  };

  const save = async () => {
    setErr("");
    setSaved("");
    if (!selected) return;
    if (!nameZh.trim()) { setErr(t("adminFillMissing")); return; }
    setBusy(true);
    const res = await adminSetLeaderName(selected.slug, nameZh.trim());
    setBusy(false);
    if (!res.ok) {
      setErr(/Could not find the function|PGRST202|admin_set_leader_name/i.test(res.error) ? t("adminNameNeedMigration") : res.error);
      return;
    }
    if (res.data?.error) { setErr(res.data.error); return; }
    if (res.data && res.data.changed === false) { setSaved(t("adminNameUnchanged")); return; }
    void loadDbLeaders(); // refresh the merged roster so the new name shows at once
    setSaved(`${t("adminNameUpdated")} ${nameZh.trim()}`);
    onDone(`${t("adminNameUpdated")} ${selected.nameEn}: ${nameZh.trim()}`);
  };

  const isStatic = selected ? LEADERS.some((l) => l.slug === selected.slug) : false;

  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{t("adminEditName")}</div>
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setSelected(null); setSaved(""); }}
        placeholder={t("adminEditNameSearch")}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
      />
      {matches.length > 0 && !selected && (
        <div style={{ marginTop: 8, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
          {matches.map((l) => (
            <button
              key={l.slug}
              onClick={() => pick(l)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderBottom: "1px solid #f3f4f6", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {l.nameEn}{l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""} — {l.roleEn}
            </button>
          ))}
        </div>
      )}
      {query.trim().length >= 2 && matches.length === 0 && !selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminEditNameNotFound")}</div>
      )}
      {selected && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>
            {selected.nameEn} · {selected.countryEn}
          </div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t("adminNameZh")}</label>
          <input
            value={nameZh}
            onChange={(e) => setNameZh(e.target.value)}
            disabled={busy}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
          />
          {isStatic && (
            <div style={{ fontSize: 13, color: "#92400e", marginTop: 8 }}>{t("adminNameStaticNote")}</div>
          )}
          <button
            onClick={() => void save()}
            disabled={busy}
            style={{ marginTop: 10, padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
          >
            {t("adminEditName")}
          </button>
        </div>
      )}
      {!selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminEditNamePick")}</div>
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {saved && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>{saved}</div>
      )}
    </div>
  );
}

// Portrait licenses (same five as /upload-portrait): the owner picks
// the license of the replacement file — AI-generated for AI portraits,
// or the Commons license for a real photo.
const REPLACE_LICENSES = ["Public domain", "CC0", "CC BY", "CC BY-SA", "AI-generated"];

/** Replace a leader's portrait directly (Li, 2026-12-09 — Liang
 * Huiling's portrait is a side profile and fails the front-facing
 * portrait rule). The detail page hides the "Suggest a better
 * portrait" button once a portrait exists, so a bad portrait could
 * not be replaced through the UI at all. This owner-only form in the
 * Portraits tab uploads a new 1200x1600 JPEG and swaps
 * leaders.photo_url at once (migration 0022) — no approval queue.
 * The old file stays in Storage; it simply stops being displayed. */
function ReplacePhotoForm({ onDone }: { onDone: (msg: string) => void }) {
  const { t, allLeaders, leaderPhotos, loadLeaderPhotos, refreshLeaderPhoto, loadDbLeaders } = useApp();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Leader | null>(null);
  const [license, setLicense] = useState("AI-generated");
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState("");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");

  const matches = query.trim().length < 2 ? [] : allLeaders.filter((l) => {
    const q = query.trim().toLowerCase();
    return l.nameEn.toLowerCase().includes(q) || l.nameZh.includes(query.trim());
  }).slice(0, 8);

  const pick = (l: Leader) => {
    setSelected(l);
    setQuery(`${l.nameEn}${l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""}`);
    setErr("");
    setSaved("");
    setFile(null);
    setFileName("");
    setPreview("");
    setDims(null);
    void loadLeaderPhotos([l.slug]);
  };

  // Resolve a DB photo_url to a displayable URL: a full http URL is
  // used as-is; a bare Commons filename goes through Special:FilePath.
  const currentPhotoUrl = (v: string | null | undefined): string | null => {
    if (!v) return null;
    if (v.startsWith("http")) return v;
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(v)}?width=300`;
  };
  const currentPhoto = selected ? currentPhotoUrl(leaderPhotos[selected.slug]?.photoUrl) : null;

  const clearFile = () => {
    setFile(null);
    setFileName("");
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setDims(null);
  };

  const onFile = (f: File | null) => {
    setErr("");
    setSaved("");
    if (!f) return;
    const isJpeg = f.type === "image/jpeg" || (f.type === "" && /\.jpe?g$/i.test(f.name));
    if (!isJpeg) {
      clearFile();
      setErr(t("uploadErrorType"));
      return;
    }
    if (f.size > UNDERLIGHT_MAX_BYTES) {
      clearFile();
      setErr(t("uploadErrorTooBig"));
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
        setErr(t("uploadErrorDimensions").replace("{w}", String(w)).replace("{h}", String(h)));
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
      setErr(t("uploadErrorType"));
    };
    img.src = url;
  };

  const replace = async () => {
    setErr("");
    setSaved("");
    if (!selected) return;
    if (!file || !dims) {
      setErr(t("adminReplacePhotoNoFile"));
      return;
    }
    if (!supabase) {
      setErr(t("backendNotConfigured"));
      return;
    }
    setBusy(true);
    const path = `${selected.slug}/${getDeviceHash()}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("portraits")
      .upload(path, file, { contentType: "image/jpeg", upsert: false });
    if (upErr) {
      setBusy(false);
      setErr(t("uploadErrorUploadFailed").replace("{detail}", upErr.message));
      return;
    }
    const { data } = supabase.storage.from("portraits").getPublicUrl(path);
    const res = await adminSetLeaderPhoto(selected.slug, data.publicUrl, license);
    setBusy(false);
    if (!res.ok) {
      setErr(/Could not find the function|PGRST202|admin_set_leader_photo/i.test(res.error) ? t("adminReplacePhotoNeedMigration") : res.error);
      return;
    }
    if (res.data?.error) { setErr(res.data.error); return; }
    if (res.data && res.data.changed === false) { setSaved(t("adminReplacePhotoUnchanged")); return; }
    await refreshLeaderPhoto(selected.slug);
    void loadDbLeaders();
    setSaved(t("adminReplacePhotoUpdated"));
    onDone(`${t("adminReplacePhotoUpdated")} ${selected.nameEn}`);
    clearFile();
  };

  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{t("adminReplacePhoto")}</div>
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setSelected(null); setSaved(""); }}
        placeholder={t("adminReplacePhotoSearch")}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
      />
      {matches.length > 0 && !selected && (
        <div style={{ marginTop: 8, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
          {matches.map((l) => (
            <button
              key={l.slug}
              onClick={() => pick(l)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderBottom: "1px solid #f3f4f6", background: "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {l.nameEn}{l.nameZh && l.nameZh !== l.nameEn ? ` · ${l.nameZh}` : ""} — {l.roleEn}
            </button>
          ))}
        </div>
      )}
      {query.trim().length >= 2 && matches.length === 0 && !selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminReplacePhotoNotFound")}</div>
      )}
      {selected && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>
            {selected.nameEn} · {selected.countryEn}
          </div>
          {currentPhoto ? (
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 12 }}>
              <img src={currentPhoto} alt="" style={{ width: 90, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }} />
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.6 }}>{t("adminReplacePhotoCurrent")}</div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>{t("adminReplacePhotoNoCurrent")}</div>
          )}
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t("uploadLicenseLabel")}</label>
          <select
            value={license}
            onChange={(e) => setLicense(e.target.value)}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, marginBottom: 12 }}
          >
            {REPLACE_LICENSES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t("adminReplacePhotoNew")}</label>
          <input
            type="file"
            accept="image/jpeg,.jpg,.jpeg"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            disabled={busy}
            style={{ display: "block", width: "100%", fontSize: 14, marginBottom: 8 }}
          />
          {preview && dims && (
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 8 }}>
              <img src={preview} alt="" style={{ width: 90, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }} />
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.6 }}>{fileName}<br />{dims.w}×{dims.h}</div>
            </div>
          )}
          <button
            onClick={() => void replace()}
            disabled={busy || !file}
            style={{ marginTop: 4, padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
          >
            {busy ? t("uploadUploading") : t("adminReplacePhoto")}
          </button>
        </div>
      )}
      {!selected && (
        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 8 }}>{t("adminReplacePhotoPick")}</div>
      )}
      {err && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#fee2e2", borderRadius: 8, padding: "8px 10px" }}>{err}</div>
      )}
      {saved && (
        <div style={{ fontSize: 13, marginTop: 10, background: "#dcfce7", borderRadius: 8, padding: "8px 10px" }}>{saved}</div>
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
        <StanceIcon stance={r.stance === "positive" ? "positive" : "negative"} size={20} />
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
        <StanceIcon stance={r.stance === "positive" ? "positive" : "negative"} size={20} />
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
// Underlight tab (Li, 2026-12-07): the owner uploads a leader's
// bottom-lit "negative" portrait himself — no more sending images to
// the assistant for a code push. The file goes to the "portraits"
// bucket (path underlight/<slug>/...) and set_underlight (migration
// 0015, owner-only) points the leaders row at it; the detail page and
// homepage cards then cross-fade to it as the share goes negative.
// Only the owner ever sees /admin, and the RPC enforces owner too.
const UNDERLIGHT_MAX_BYTES = 5 * 1024 * 1024;

function UnderlightTab() {
  const { t, lang, allLeaders, leaderPhotos, refreshLeaderPhoto } = useApp();
  const [q, setQ] = useState("");
  const [slug, setSlug] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState("");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [withUnder, setWithUnder] = useState<{ slug: string; url: string }[]>([]);
  // Alignment check (Li, 2026-12-07 — the three uploaded pairs do not
  // line up because the originals were not all 1200×1600): when a
  // candidate underlight file is chosen, overlay it on the normal
  // portrait with a drag slider, so the owner can see misalignment
  // BEFORE uploading instead of after.
  const [blend, setBlend] = useState(50);

  const loadWithUnder = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from("leaders")
      .select("slug, underlight_url")
      .not("underlight_url", "is", null);
    if (data) {
      setWithUnder(
        (data as { slug: string; underlight_url: string }[]).map((r) => ({ slug: r.slug, url: r.underlight_url })),
      );
    }
  }, []);

  useEffect(() => {
    void loadWithUnder();
  }, [loadWithUnder]);

  const leaders = allLeaders;
  const leader = slug ? leaders.find((l) => l.slug === slug) : undefined;
  const current = slug ? leaderPhotos[slug]?.underlightUrl ?? null : null;
  const hasPortrait = !!leader && !!((slug && leaderPhotos[slug]?.photoUrl) || leader.photoFile);
  // Normal portrait at full width for the alignment overlay: the DB
  // portrait URL when there is one, else the Commons original at
  // width 1200 (the same file the underlight must be cropped from).
  // NOTE (Li, 2026-12-08 — the download button 404'd for Trump): the DB
  // photo_url for Wikimedia leaders is a BARE FILENAME, not a URL
  // ("Official Presidential Portrait...jpg"), so using it raw made the
  // browser resolve it relative to /admin/ and open a 404 page. Both
  // sources (DB photo_url and static photoFile) can be a bare filename
  // or a full http URL, so both go through toPortraitUrl.
  const toPortraitUrl = (v: string | null | undefined): string | null => {
    if (!v) return null;
    if (v.startsWith("http")) return v;
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(v)}?width=1200`;
  };
  const normalUrl = slug
    ? toPortraitUrl(leaderPhotos[slug]?.photoUrl) ||
      (leader?.photoFile ? toPortraitUrl(leader.photoFile) : null)
    : null;
  // Same-origin proxy for the download (Li, 2026-12-10): the browser
  // CORS load of the Wikimedia file failed in the owner's browser
  // (Special:FilePath redirect chain), so the download fetches
  // through /download-portrait (Pages Function, server-side fetch,
  // no browser CORS). Bare Commons filenames go via ?file= (the
  // Function requests ?width=1600); full URLs go via ?src= (host
  // allowlisted in the Function). The raw source value is used here,
  // not normalUrl, so the Function picks the right form.
  const photoSource = slug
    ? leaderPhotos[slug]?.photoUrl || leader?.photoFile || null
    : null;
  const proxyUrl = photoSource
    ? photoSource.startsWith("http")
      ? `/download-portrait?src=${encodeURIComponent(photoSource)}`
      : `/download-portrait?file=${encodeURIComponent(photoSource)}`
    : null;
  const qq = q.trim().toLowerCase();
  const matches = qq
    ? leaders
        .filter(
          (l) =>
            l.nameEn.toLowerCase().includes(qq) ||
            (l.nameZh || "").toLowerCase().includes(qq) ||
            l.slug.toLowerCase().includes(qq),
        )
        .slice(0, 8)
    : [];

  const pick = (s: string) => {
    setSlug(s);
    setMsg("");
    setErr("");
    setFile(null);
    setFileName("");
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setDims(null);
    void refreshLeaderPhoto(s);
  };

  const clearFile = () => {
    setFile(null);
    setFileName("");
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setDims(null);
  };

  const onFile = (f: File | null) => {
    setMsg("");
    setErr("");
    if (!f) return;
    const isJpeg = f.type === "image/jpeg" || (f.type === "" && /\.jpe?g$/i.test(f.name));
    if (!isJpeg) {
      clearFile();
      setErr(t("uploadErrorType"));
      return;
    }
    if (f.size > UNDERLIGHT_MAX_BYTES) {
      clearFile();
      setErr(t("uploadErrorTooBig"));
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
        setErr(t("uploadErrorDimensions").replace("{w}", String(w)).replace("{h}", String(h)));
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
      setErr(t("uploadErrorType"));
    };
    img.src = url;
  };

  const doUpload = async () => {
    setMsg("");
    setErr("");
    if (!leader || !file || !dims) {
      setErr(t("uploadErrorNoFile"));
      return;
    }
    if (!supabase) {
      setErr(t("backendNotConfigured"));
      return;
    }
    setBusy(true);
    const path = `underlight/${leader.slug}/${getDeviceHash()}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("portraits")
      .upload(path, file, { contentType: "image/jpeg", upsert: false });
    if (upErr) {
      setBusy(false);
      setErr(t("uploadErrorUploadFailed").replace("{detail}", upErr.message));
      return;
    }
    const { data } = supabase.storage.from("portraits").getPublicUrl(path);
    const res = await setUnderlight(leader.slug, data.publicUrl);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    if (res.data?.error) {
      const e = res.data.error as string;
      setErr(/Could not find the function|PGRST202|set_underlight/i.test(e) ? t("underlightNeedMigration") : e);
      return;
    }
    clearFile();
    await refreshLeaderPhoto(leader.slug);
    await loadWithUnder();
    setMsg(t("underlightUploaded"));
  };

  const doRemove = async () => {
    setMsg("");
    setErr("");
    if (!leader) return;
    setBusy(true);
    const res = await setUnderlight(leader.slug, null);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    if (res.data?.error) {
      const e = res.data.error as string;
      setErr(/Could not find the function|PGRST202|set_underlight/i.test(e) ? t("underlightNeedMigration") : e);
      return;
    }
    await refreshLeaderPhoto(leader.slug);
    await loadWithUnder();
    setMsg(t("underlightRemoved"));
  };

  // Download the exact site portrait (Li, 2026-12-08): the underlight
  // workflow starts from the 1200×1600 file the site shows — the AI
  // must relight THAT file, not a Commons original or another crop,
  // or the two photos will not line up.
  // (Li, 2026-12-10 — most Commons originals are NOT 1200×1600:
  // the site only DISPLAYS them in a 3:4 cover-crop, so the download
  // normalizes on a canvas first: center 3:4 cover-crop, the same
  // crop the site shows with object-fit: cover, scaled to exactly
  // 1200×1600 and exported as JPEG.)
  // (Li, 2026-12-10 — the download must ALWAYS be the page-displayed
  // size, no matter what: the old code silently fell back to opening
  // the raw ?width=1200 thumbnail in a new tab when the canvas path
  // failed, and Wikimedia rounds that up to a 1280×1818 thumb — so
  // the owner saved a wrong-size file. The load now goes through the
  // same-origin /download-portrait proxy first (no browser CORS at
  // all), then a direct <img crossOrigin="anonymous">, then fetch;
  // if all fail it shows an error and downloads NOTHING — a
  // wrong-size file must never be handed out as the download.)
  const loadPortraitImage = async (): Promise<HTMLImageElement> => {
    const loadFrom = (src: string, crossOrigin: boolean) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        if (crossOrigin) im.crossOrigin = "anonymous";
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("image load failed"));
        im.src = src;
      });
    const loadBlob = async (blob: Blob): Promise<HTMLImageElement> => {
      const blobUrl = URL.createObjectURL(blob);
      try {
        return await loadFrom(blobUrl, false);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    };
    // 1) Same-origin proxy (no CORS). 2) Direct <img> with CORS.
    // 3) fetch + blob (same-origin Image from the blob).
    const attempts: Array<() => Promise<HTMLImageElement>> = [];
    if (proxyUrl) {
      attempts.push(async () => {
        const res = await fetch(proxyUrl);
        if (!res.ok) throw new Error("proxy failed");
        return loadBlob(await res.blob());
      });
    }
    if (normalUrl) {
      attempts.push(() => loadFrom(normalUrl, true));
      attempts.push(async () => {
        const res = await fetch(normalUrl);
        if (!res.ok) throw new Error("fetch failed");
        return loadBlob(await res.blob());
      });
    }
    let lastErr: unknown = new Error("no portrait source");
    for (const attempt of attempts) {
      try {
        return await attempt();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  };
  const downloadPortrait = async () => {
    setMsg("");
    setErr("");
    if (!leader || (!normalUrl && !proxyUrl)) return;
    try {
      const img = await loadPortraitImage();
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1600;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const targetRatio = 3 / 4;
      const imgRatio = iw / ih;
      let sw: number, sh: number, sx: number, sy: number;
      if (imgRatio > targetRatio) {
        sh = ih; sw = ih * targetRatio; sx = (iw - sw) / 2; sy = 0;
      } else {
        sw = iw; sh = iw / targetRatio; sx = 0; sy = (ih - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 1200, 1600);
      const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!out) throw new Error("encode failed");
      const url = URL.createObjectURL(out);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${leader.slug}-portrait.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(t("underlightDownloaded"));
    } catch {
      setErr(t("underlightDownloadFailed"));
    }
  };

  return (
    <div>
      <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.6, margin: "0 0 12px" }}>{t("underlightIntro")}</p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("underlightSearch")}
        style={{ display: "block", width: "100%", boxSizing: "border-box", marginBottom: 8, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
      />
      {matches.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
          {matches.map((l) => (
            <button
              key={l.slug}
              onClick={() => pick(l.slug)}
              style={{ textAlign: "left", padding: "8px 12px", borderRadius: 8, border: slug === l.slug ? "2px solid #111827" : "1px solid #e5e7eb", background: slug === l.slug ? "#f9fafb" : "#fff", cursor: "pointer", fontSize: 14 }}
            >
              {leaderName(l, lang)} · {l.roleEn}
            </button>
          ))}
        </div>
      )}
      {!leader && <p style={{ fontSize: 14, color: "#6b7280" }}>{t("underlightPickLeader")}</p>}
      {leader && (
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#10233f", marginBottom: 4 }}>
            {leaderName(leader, lang)} · {leader.roleEn}
          </div>
          {hasPortrait && normalUrl && (
            <button
              onClick={downloadPortrait}
              style={{ padding: "8px 18px", borderRadius: 999, border: "1px solid #111827", background: "#fff", color: "#111827", fontWeight: 700, fontSize: 14, cursor: "pointer", marginBottom: 12 }}
            >
              ⬇ {t("underlightDownloadPortrait")}
            </button>
          )}
          {!hasPortrait && (
            <p style={{ fontSize: 13, color: "#92400e", background: "#fef3c7", borderRadius: 8, padding: "8px 12px", margin: "8px 0" }}>
              {t("underlightNoPortrait")}
            </p>
          )}
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>{t("underlightCurrent")}</div>
          {current ? (
            <img src={current} alt="" style={{ width: 150, aspectRatio: "3 / 4", objectFit: "cover", borderRadius: 8, display: "block", marginBottom: 12 }} />
          ) : (
            <p style={{ fontSize: 14, color: "#6b7280", margin: "0 0 12px" }}>{t("underlightNone")}</p>
          )}
          <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{t("underlightChooseFile")}</label>
          <input
            type="file"
            accept="image/jpeg,.jpg,.jpeg"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            style={{ display: "block", marginBottom: 8, fontSize: 14 }}
          />
          {preview && (
            <img src={preview} alt="" style={{ width: 150, aspectRatio: "3 / 4", objectFit: "cover", borderRadius: 8, display: "block", marginBottom: 12 }} />
          )}
          {preview && normalUrl && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.5, marginBottom: 8 }}>{t("underlightAlign")}</div>
              <div style={{ position: "relative", width: 240, aspectRatio: "3 / 4", borderRadius: 8, overflow: "hidden", background: "#111827" }}>
                <img src={normalUrl} alt={t("underlightAlignNormal")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill" }} />
                <img src={preview} alt={t("underlightAlignUnder")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", opacity: blend / 100 }} />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={blend}
                onChange={(e) => setBlend(Number(e.target.value))}
                aria-label={t("underlightAlign")}
                style={{ width: 240, marginTop: 8 }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", width: 240, fontSize: 12, color: "#6b7280" }}>
                <span>{t("underlightAlignNormal")}</span>
                <span>{blend}%</span>
                <span>{t("underlightAlignUnder")}</span>
              </div>
            </div>
          )}
          {fileName && <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 12px" }}>{fileName}{dims ? ` · ${dims.w}×${dims.h}` : ""}</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={doUpload}
              disabled={busy || !file}
              style={{ padding: "10px 22px", borderRadius: 999, border: "none", background: busy || !file ? "#9ca3af" : "#111827", color: "#fff", fontWeight: 700, fontSize: 14, cursor: busy || !file ? "default" : "pointer" }}
            >
              {t("underlightUpload")}
            </button>
            {current && (
              <button
                onClick={doRemove}
                disabled={busy}
                style={{ padding: "10px 22px", borderRadius: 999, border: "1px solid #dc2626", background: "#fff", color: "#dc2626", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
              >
                {t("underlightRemove")}
              </button>
            )}
          </div>
          {err && <p style={{ fontSize: 14, color: "#dc2626", margin: "12px 0 0" }}>{err}</p>}
          {msg && <p style={{ fontSize: 14, color: "#15803d", margin: "12px 0 0" }}>✓ {msg}</p>}
        </div>
      )}
      {withUnder.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: "#10233f", margin: "0 0 8px" }}>{t("underlightHasList")} ({withUnder.length})</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {withUnder.map((w) => {
              const l = leaders.find((x) => x.slug === w.slug);
              return (
                <button
                  key={w.slug}
                  onClick={() => pick(w.slug)}
                  style={{ padding: "6px 12px", borderRadius: 999, border: "1px solid #e5e7eb", background: slug === w.slug ? "#111827" : "#fff", color: slug === w.slug ? "#fff" : "#111827", cursor: "pointer", fontSize: 13 }}
                >
                  {l ? leaderName(l, lang) : w.slug}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Users tab (Li, 2026-12-07): the owner adjusts a registered user's
// points (= level), Certified Contributor, Pro time, revoked (ban),
// and owner flag. Levels are computed from points, exactly like the
// profile page (6-tier ranks, Li 2026-12-09): Diamond 2000+,
// Platinum 1000+, Gold Star 500+, Silver Star 200+, Bronze Star 50+,
// else Novice. Only the owner ever sees /admin, and the RPCs
// enforce owner server-side; emails are shown only here, never to
// other users. Every change is logged to admin_activity (Activity
// tab) by the RPC. The owner can never change their own owner flag
// (the RPC refuses it, and the button is hidden for their own row).
function UsersTab() {
  const { t, user } = useApp();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [pointsInput, setPointsInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await listUsers();
    setLoading(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    if (Array.isArray(res.data)) {
      setUsers(res.data);
      return;
    }
    const e = (res.data as { error?: string } | undefined)?.error || "";
    if (/Could not find the function|PGRST202|list_users/i.test(e)) setNeedsMigration(true);
    else setErr(e);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 6-tier ranks (Li, 2026-12-09; same thresholds as /points): Diamond 2000+,
  // Platinum 1000+, Gold Star 500+, Silver Star 200+, Bronze Star 50+, else Novice.
  const levelOf = (points: number) =>
    points >= 2000 ? t("rankDiamond") : points >= 1000 ? t("rankPlatinum") : points >= 500 ? t("levelGold") : points >= 200 ? t("levelExperienced") : points >= 50 ? t("noviceReviewer") : t("rankNovice");
  const isPro = (u: AdminUser) => !!u.pro_until && new Date(u.pro_until).getTime() > Date.now();

  const qq = q.trim().toLowerCase();
  const visible = users.filter(
    (u) => !qq || u.display_name.toLowerCase().includes(qq) || u.email.toLowerCase().includes(qq),
  );
  const selected = users.find((u) => u.id === selectedId);
  const isSelf = !!selected && !!user && selected.id === user.id;

  const pick = (u: AdminUser) => {
    setSelectedId(u.id);
    setPointsInput(String(u.points));
    setMsg("");
    setErr("");
  };

  const apply = async (patch: Parameters<typeof adminSetUser>[1], confirmMsg?: string) => {
    if (!selected) return;
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setMsg("");
    setErr("");
    setBusy(true);
    const res = await adminSetUser(selected.id, patch);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    if (res.data?.error) {
      const e = res.data.error as string;
      setErr(/Could not find the function|PGRST202|admin_set_user/i.test(e) ? t("usersNeedMigration") : e);
      return;
    }
    await load();
    setMsg(t("usersUpdated").replace("{name}", selected.display_name));
  };

  const savePoints = async () => {
    const n = Number(pointsInput);
    if (!Number.isInteger(n) || n < 0) {
      setErr(t("usersPointsInvalid"));
      return;
    }
    await apply({ points: n });
  };

  return (
    <div>
      <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.6, margin: "0 0 12px" }}>{t("usersIntro")}</p>
      {needsMigration && (
        <p style={{ fontSize: 14, background: "#fef3c7", borderRadius: 8, padding: 12, lineHeight: 1.6 }}>{t("usersNeedMigration")}</p>
      )}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("usersSearch")}
        style={{ display: "block", width: "100%", boxSizing: "border-box", marginBottom: 8, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
      />
      {loading && <p style={{ fontSize: 14, color: "#6b7280" }}>…</p>}
      {!loading && !needsMigration && visible.length === 0 && (
        <p style={{ fontSize: 14, color: "#6b7280" }}>{t("usersNoUsers")}</p>
      )}
      {visible.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
          {visible.map((u) => (
            <button
              key={u.id}
              onClick={() => pick(u)}
              style={{
                textAlign: "left", padding: "8px 12px", borderRadius: 8,
                border: selectedId === u.id ? "2px solid #111827" : "1px solid #e5e7eb",
                background: selectedId === u.id ? "#f9fafb" : "#fff", cursor: "pointer", fontSize: 14,
              }}
            >
              <span style={{ fontWeight: 700 }}>{u.display_name}</span>
              {" · "}
              <span style={{ color: "#6b7280" }}>{u.email}</span>
              {" · "}
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, verticalAlign: "middle" }}>
                <LevelBadge points={u.points} size={32} />
                {levelOf(u.points)} ({u.points})
              </span>
              {u.is_owner && " · 👑 Owner"}
              {u.certified && " · ★"}
              {isPro(u) && " · Pro"}
              {u.revoked && " · 🚫"}
            </button>
          ))}
        </div>
      )}
      {!selected && <p style={{ fontSize: 14, color: "#6b7280" }}>{t("usersPickUser")}</p>}
      {selected && (
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#10233f" }}>
            {selected.display_name} · {selected.email}
          </div>
          <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4, lineHeight: 1.8 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <LevelBadge points={selected.points} size={32} />
              {t("usersLevel")}: {levelOf(selected.points)} ({selected.points} {t("usersPoints")})
            </span>
            {" · "}
            {t("usersNominations")}: {selected.nominations}
            {" · "}
            {t("usersJoined")}: {new Date(selected.created_at).toLocaleDateString()}
            <br />
            {selected.is_owner && "👑 Owner · "}
            {selected.certified ? "★ Certified Contributor · " : ""}
            {isPro(selected)
              ? `Pro ${t("usersUntil")} ${new Date(selected.pro_until as string).toLocaleDateString()} · `
              : ""}
            {selected.supporter_tier ? `Supporter: ${selected.supporter_tier} · ` : ""}
            {selected.revoked ? "🚫 Revoked (banned)" : ""}
          </div>
          <div style={{ marginTop: 12 }}>
            <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
              {t("usersSetPoints")}
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                value={pointsInput}
                onChange={(e) => setPointsInput(e.target.value)}
                inputMode="numeric"
                style={{ width: 100, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }}
              />
              <button
                onClick={() => void savePoints()}
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {t("usersSavePoints")}
              </button>
              <span style={{ fontSize: 13, color: "#6b7280", alignSelf: "center" }}>
                {t("usersLevelHint")}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => void apply({ certified: !selected.certified })}
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {selected.certified ? t("usersRevokeCertified") : t("usersGrantCertified")}
            </button>
            {isPro(selected) ? (
              <button
                onClick={() => void apply({ pro_days: 0 })}
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {t("usersRevokePro")}
              </button>
            ) : (
              <button
                onClick={() => void apply({ pro_days: 30 })}
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {t("usersGrantPro30")}
              </button>
            )}
            <button
              onClick={() =>
                void apply(
                  { revoked: !selected.revoked },
                  selected.revoked ? undefined : t("usersBanConfirm").replace("{name}", selected.display_name),
                )
              }
              disabled={busy}
              style={{ padding: "8px 16px", borderRadius: 8, border: selected.revoked ? "1px solid #15803d" : "1px solid #dc2626", background: "#fff", color: selected.revoked ? "#15803d" : "#dc2626", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
            >
              {selected.revoked ? t("usersUnban") : t("usersBan")}
            </button>
            {!isSelf && (
              <button
                onClick={() =>
                  void apply(
                    { is_owner: !selected.is_owner },
                    selected.is_owner
                      ? t("usersRemoveOwnerConfirm").replace("{name}", selected.display_name)
                      : t("usersMakeOwnerConfirm").replace("{name}", selected.display_name),
                  )
                }
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontWeight: 700, cursor: "pointer", fontSize: 14 }}
              >
                {selected.is_owner ? t("usersRemoveOwner") : t("usersMakeOwner")}
              </button>
            )}
          </div>
          {isSelf && (
            <p style={{ fontSize: 13, color: "#6b7280", margin: "12px 0 0" }}>{t("usersSelfOwnerNote")}</p>
          )}
          {err && <p style={{ fontSize: 14, color: "#dc2626", margin: "12px 0 0" }}>{err}</p>}
          {msg && <p style={{ fontSize: 14, color: "#15803d", margin: "12px 0 0" }}>✓ {msg}</p>}
        </div>
      )}
    </div>
  );
}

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
  const { t, user, authReady, loadDbLeaders, allLeaders, leaderPhotos, refreshLeaderPhoto } = useApp();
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
    tb === "portraits" ? t("adminPortraits") : tb === "nominations" ? t("adminNominations") : tb === "reports" ? t("adminReports") : tb === "bans" ? t("adminBans") : tb === "reviews" ? t("adminReviews") : tb === "underlight" ? t("adminUnderlight") : tb === "users" ? t("adminUsers") : t("adminActivity");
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
      {/* Wait for auth to settle (authReady) before deciding: while the
          session is still loading, user is null and the page would
          wrongly show "log in" — Li (2026-12-09) had to wait a few
          seconds on /admin before it let him in. */}
      {!authReady && (
        <p style={{ fontSize: 14, color: "#6b7280" }}>{t("loading")}</p>
      )}
      {authReady && !user && (
        <div style={{ background: "#f3f4f6", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <p style={{ fontSize: 14, color: "#374151", margin: "0 0 12px" }}>{t("submitLoginOnly")}</p>
          <Link href="/login" style={{ display: "inline-block", padding: "10px 22px", borderRadius: 999, background: "#111827", color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>{t("logInSignUp")}</Link>
        </div>
      )}
      {authReady && user && !user.isOwner && <p style={{ fontSize: 14 }}>{t("reviewOnlyOwner")}</p>}
      {authReady && user?.isOwner && (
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
            {(["portraits", "nominations", "reports", "bans", "activity", "reviews", "underlight", "users"] as const).map((tb) => (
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
            {tab === "portraits" && (
              <>
                <ReplacePhotoForm onDone={onDone} />
                {visiblePortraits.map((s) => <PortraitCard key={s.id} s={s} onDone={onDone} />)}
              </>
            )}
            {tab === "nominations" && (
              <>
                <AddFigureForm onDone={onDone} />
                <EditRoleForm onDone={onDone} />
                <EditNameForm onDone={onDone} />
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
            {tab === "underlight" && <UnderlightTab />}
            {tab === "users" && <UsersTab />}
          </div>
        </>
      )}
    </div>
  );
}
