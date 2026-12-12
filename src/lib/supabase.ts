// Opinion Wall — Supabase client + backend access layer.
// Static export site: there is no Next.js API route and no Node server.
// Every server-side rule lives in Postgres: Row Level Security plus
// SECURITY DEFINER RPC functions in supabase/schema.sql. This file only
// calls them from the browser with the anon key.
//
// Env vars (Cloudflare Pages -> Settings -> Environment variables,
// Production AND Preview; see .env.example):
//   NEXT_PUBLIC_SUPABASE_URL
//   NEXT_PUBLIC_SUPABASE_ANON_KEY
//   SUPABASE_SERVICE_ROLE_KEY  (server/seed scripts only — NEVER NEXT_PUBLIC_)
// If the public env vars are missing, `supabase` is null and the site
// runs in read-only seed mode: leader list, search and filters still
// work, but auth / posting / voting show an honest "backend not
// configured" message instead of inventing data. The build never makes
// a Supabase request (no request happens during static prerendering).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isBackendConfigured = Boolean(url && anonKey);

// TEMPORARY (Li, 2026-12-09): ads disabled to lower the cold-start
// barrier while promotion drives traffic. Anonymous users post directly
// without watching the 15-second ad. To re-enable: set to false, push,
// and run supabase/migrations/0024-enable-ads.sql (restores the
// server-side ad-token check in post_reason).
export const ADS_DISABLED = true;

export const supabase: SupabaseClient | null = isBackendConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/** Message shown whenever an action needs the backend and it is absent. */
export const BACKEND_NOT_CONFIGURED =
  "Backend is not configured yet, so this action is unavailable. The site owner needs to connect Supabase first — no data was created.";

export function requireBackend(): SupabaseClient {
  if (!supabase) throw new Error(BACKEND_NOT_CONFIGURED);
  return supabase;
}

// ---------------------------------------------------------------------------
// RPC wrappers. Each maps 1:1 to a SECURITY DEFINER function in
// supabase/schema.sql (server timestamps, server-side checks).
// ---------------------------------------------------------------------------

export type RpcResult<T = Record<string, unknown>> =
  | { ok: true; data: T }
  | { ok: false; error: string };

async function callRpc<T>(name: string, args: Record<string, unknown>): Promise<RpcResult<T>> {
  const client = requireBackend();
  const { data, error } = await client.rpc(name, args);
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as T };
}

/** Start a 15s ad-watch session. Returns the watch id (server now()). */
export function startAdWatch(deviceHash: string, leaderSlug: string) {
  return callRpc<string>("start_ad_watch", {
    p_device_hash: deviceHash,
    p_leader_slug: leaderSlug,
  });
}

/**
 * Ask the server for a one-time ad token. The server only issues it when
 * now - started_at >= 15s. Token lives 2 minutes and is single-use.
 * Returns the token string, or null when the 15s have not elapsed yet.
 */
export function issueAdToken(watchId: string, deviceHash: string) {
  return callRpc<string | null>("issue_ad_token", {
    p_watch_id: watchId,
    p_device_hash: deviceHash,
  });
}

/** How many accounts this device registered in the last 24h. */
export function checkRegistrationLimit(deviceHash: string) {
  return callRpc<number>("check_registration_limit", { p_device_hash: deviceHash });
}

/** Log a successful registration against the device (anti-brush). */
export function logRegistration(deviceHash: string, email: string) {
  return callRpc<null>("log_registration", {
    p_device_hash: deviceHash,
    p_email: email,
  });
}

/** Post a reason. Server enforces uniqueness, length limits, ad token.
 * displayName (Li, 2026-12-11) is the anonymous author's name — typed
 * or auto-generated client-side, stored server-side (migration 0025)
 * and shown to everyone; "Anonymous" never appears as an author. */
export function postReason(args: {
  leaderSlug: string;
  stance: "positive" | "negative";
  text: string;
  originalLang: string;
  sourceUrl?: string | null;
  adToken?: string | null;
  deviceHash: string;
  rebuttingId?: string | null;
  collapseLabel?: string | null;
  dimensions?: string[];
  displayName?: string | null;
}) {
  return callRpc<{ id?: string; collapsed?: boolean; collapse_label?: string | null; needs_source?: boolean; error?: string }>("post_reason", {
    p_leader_slug: args.leaderSlug,
    p_stance: args.stance,
    p_text: args.text,
    p_original_lang: args.originalLang,
    p_source_url: args.sourceUrl ?? null,
    p_ad_token: args.adToken ?? null,
    p_device_hash: args.deviceHash,
    p_rebutting_id: args.rebuttingId ?? null,
    p_collapse_label: args.collapseLabel ?? null,
    p_dimensions: args.dimensions ?? null,
    p_display_name: args.displayName ?? null,
  });
}

/** Edit your own post (text + source link only; stance cannot change). */
export function editReason(args: {
  reasonId: string;
  text: string;
  sourceUrl?: string | null;
  sourceType?: string | null;
  collapseLabel?: string | null;
  deviceHash: string;
  // AI's fresh dimension classification (null = keep the stored value —
  // the AI was unavailable, so the dimensions are untouched).
  dimensions?: string[] | null;
}) {
  return callRpc<{ id?: string; collapsed?: boolean; collapse_label?: string | null; edited_at?: string; error?: string }>("edit_reason", {
    p_reason_id: args.reasonId,
    p_text: args.text,
    p_source_url: args.sourceUrl ?? null,
    p_source_type: args.sourceType ?? null,
    p_collapse_label: args.collapseLabel ?? null,
    p_device_hash: args.deviceHash,
    p_dimensions: args.dimensions ?? null,
  });
}

/** Delete your own post. The vote disappears with it. */
export function deleteReason(reasonId: string, deviceHash: string) {
  return callRpc<{ ok?: boolean; error?: string }>("delete_reason", {
    p_reason_id: reasonId,
    p_device_hash: deviceHash,
  });
}

/** Like/dislike a reason. Tap again to cancel; tap the other side to flip. */
export function toggleEndorsement(reasonId: string, dir: 1 | -1, deviceHash: string) {
  return callRpc<{ likes: number; dislikes: number }>("toggle_endorsement", {
    p_reason_id: reasonId,
    p_dir: dir,
    p_device_hash: deviceHash,
  });
}

/** Add a follow-up: kind 'support' (same side) or 'rebuttal' (other side). */
export function addRebuttal(
  reasonId: string,
  kind: "support" | "rebuttal",
  text: string,
  deviceHash: string,
  displayName?: string | null,
) {
  return callRpc<{ id?: string; error?: string }>("add_rebuttal", {
    p_reason_id: reasonId,
    p_kind: kind,
    p_text: text,
    p_device_hash: deviceHash,
    p_display_name: displayName ?? null,
  });
}

/** Report a reason for owner review. One report per device per reason. */
export function reportReason(reasonId: string, reason: string, deviceHash: string) {
  return callRpc<null>("report_reason", {
    p_reason_id: reasonId,
    p_reason: reason,
    p_device_hash: deviceHash,
  });
}

/**
 * Record 1 violation for the CALLER. The function inserts a row for the
 * caller's own account (when logged in) or device (anonymous) and returns
 * that account/device's total violation count. Automatic 3-strike ban
 * (Li, 2026-12-06): at 3 total violations the device is inserted into
 * banned_devices and a logged-in account is set revoked = true; `muted`
 * is true when THIS call triggered the ban.
 */
export function recordViolation(kind: string, deviceHash: string) {
  return callRpc<{ count?: number; muted?: boolean; error?: string }>("record_violation", {
    p_kind: kind,
    p_device_hash: deviceHash,
  });
}

/**
 * 3-strike ban status (Li, 2026-12-06). One RPC call answers both
 * questions: whether this device is in banned_devices, and whether the
 * signed-in account has revoked = true. The RPC is security definer
 * because banned_devices has RLS enabled with no select policy, so a
 * direct client read would always return nothing.
 */
export function checkBanStatus(deviceHash: string) {
  return callRpc<{ device_banned?: boolean; account_revoked?: boolean }>("check_ban_status", {
    p_device_hash: deviceHash,
  });
}

/** True when this device is in banned_devices (3 strikes). */
export async function isDeviceBanned(deviceHash: string): Promise<boolean> {
  const res = await checkBanStatus(deviceHash);
  return res.ok && res.data?.device_banned === true;
}

/** True when the signed-in account has been revoked (3 strikes). */
export async function isAccountRevoked(): Promise<boolean> {
  const res = await checkBanStatus("");
  return res.ok && res.data?.account_revoked === true;
}

/** Owner-only: remove a device from banned_devices. */
export function unbanDevice(deviceHash: string) {
  return callRpc<{ ok?: boolean; error?: string }>("unban_device", {
    p_device_hash: deviceHash,
  });
}

/** Owner-only: clear revoked on an account. */
export function unbanAccount(accountId: string) {
  return callRpc<{ ok?: boolean; error?: string }>("unban_account", {
    p_account_id: accountId,
  });
}

/** Add a style tag in the user's own language. */
export function addTag(leaderSlug: string, label: string, lang: string, deviceHash: string) {
  return callRpc<{ id?: string; error?: string }>("add_tag", {
    p_leader_slug: leaderSlug,
    p_label: label,
    p_lang: lang,
    p_device_hash: deviceHash,
  });
}

/** Vote for a tag (toggle). */
export function voteTag(tagId: string, deviceHash: string) {
  return callRpc<{ votes: number }>("vote_tag", {
    p_tag_id: tagId,
    p_device_hash: deviceHash,
  });
}

// ---------------------------------------------------------------------------
// Weekly PK Events (Li, 2026-12-10). One PK per week: users vote for ONE
// of the two leaders (one vote per device per event) and comment on the
// matchup. Event metadata lives in src/data/pk-events.ts (static);
// votes + comments live in pk_votes / pk_comments (migration 0024).
// Writes go through SECURITY DEFINER RPCs (same pattern as post_reason
// / toggle_endorsement); reads are direct anon SELECTs under RLS.
// When migration 0024 has not been run yet, these calls fail honestly
// and the PK UI degrades to showing the matchup + leader ratings.
// ---------------------------------------------------------------------------

export type PkVoteCounts = { leaderA: number; leaderB: number; total: number };

/** Cast a PK vote. One vote per device per event (unique index). */
export function castPkVote(eventSlug: string, leaderSlug: string, deviceHash: string) {
  return callRpc<{ ok?: boolean; already_voted?: boolean; error?: string }>("cast_pk_vote", {
    p_event_slug: eventSlug,
    p_leader_slug: leaderSlug,
    p_device_hash: deviceHash,
  });
}

/** Post a comment on a PK matchup. Side (leader_slug) is optional. */
export function postPkComment(args: {
  eventSlug: string;
  leaderSlug?: string | null;
  text: string;
  originalLang: string;
  deviceHash: string;
  collapseLabel?: string | null;
}) {
  return callRpc<{ id?: string; collapsed?: boolean; error?: string }>("post_pk_comment", {
    p_event_slug: args.eventSlug,
    p_leader_slug: args.leaderSlug ?? null,
    p_text: args.text,
    p_original_lang: args.originalLang,
    p_device_hash: args.deviceHash,
    p_collapse_label: args.collapseLabel ?? null,
  });
}

/** Delete your own PK comment (device must match the author). */
export function deletePkComment(commentId: string, deviceHash: string) {
  return callRpc<{ ok?: boolean; error?: string }>("delete_pk_comment", {
    p_comment_id: commentId,
    p_device_hash: deviceHash,
  });
}

export type PkCommentRow = {
  id: string;
  event_slug: string;
  leader_slug: string | null;
  account_id: string | null;
  device_hash: string | null;
  text: string;
  original_lang: string;
  collapsed: boolean;
  collapse_label: string | null;
  created_at: string;
};

export type PkVoteRow = {
  event_slug: string;
  leader_slug: string;
  device_hash: string | null;
  account_id: string | null;
};

/** Nominate a figure (name / Wikipedia link / Wikidata QID). */
export function submitNomination(args: {
  name: string;
  wikiUrl?: string | null;
  wikidataId?: string | null;
  deviceHash: string;
}) {
  return callRpc<{ id?: string; error?: string }>("submit_nomination", {
    p_name: args.name,
    p_wiki_url: args.wikiUrl ?? null,
    p_wikidata_id: args.wikidataId ?? null,
    p_device_hash: args.deviceHash,
  });
}

/** Suggest a Wikimedia portrait for a leader (PD / CC0 / CC BY only). */
export function suggestPortrait(args: {
  leaderSlug: string;
  photoFile: string;
  license: string;
  deviceHash: string;
}) {
  return callRpc<{ id?: string; error?: string }>("suggest_portrait", {
    p_leader_slug: args.leaderSlug,
    p_photo_file: args.photoFile,
    p_license: args.license,
    p_device_hash: args.deviceHash,
  });
}

export type PortraitSuggestion = {
  id: string;
  leader_slug: string;
  leader_name_en: string;
  photo_file: string;
  license: string;
  status: string;
  review_note: string | null;
  created_at: string;
  suggested_by_name: string | null;
};

/** Owner-only: list figure nominations by status (migration 0010).
 * review_nomination already stores the rejection reason in
 * figure_nominations.review_note (schema.sql). */
export type Nomination = {
  id: string;
  name: string;
  wiki_url: string | null;
  wikidata_id: string | null;
  status: string;
  review_note: string | null;
  /** Why the auto-review left this nomination pending (migration
   * 0012). Null when the owner or auto-review has not left a note. */
  auto_note?: string | null;
  created_at: string;
  submitter_name: string | null;
};

export function listNominations(status: "pending" | "approved" | "rejected") {
  return callRpc<Nomination[] | { error?: string }>("list_figure_nominations", {
    p_status: status,
  });
}

/** Owner-only: approve (true) or reject (false) a nomination.
 * `note` is the rejection reason; it is stored on the row. Approving
 * awards the submitter +20 points (review_nomination RPC). */
export function reviewNomination(nominationId: string, approve: boolean, note?: string | null) {
  return callRpc<{ ok?: boolean; error?: string }>("review_nomination", {
    p_nomination_id: nominationId,
    p_approve: approve,
    p_note: note ?? null,
  });
}

/** Owner-only: list portrait suggestions by status (migration 0009).
 * The RPC returns a JSONB array on success, or { error } when the
 * caller is not the owner — check for that object at the call site. */
export function listPortraitSuggestions(status: "pending" | "approved" | "rejected") {
  return callRpc<PortraitSuggestion[] | { error?: string }>("list_portrait_suggestions", {
    p_status: status,
  });
}

/** Owner-only: approve (true) or reject (false) a portrait suggestion.
 * `note` is the rejection reason (migration 0010); stored on the row. */
export function approvePortrait(suggestionId: string, approve: boolean, note?: string | null) {
  return callRpc<{ ok?: boolean; error?: string }>("approve_portrait", {
    p_suggestion_id: suggestionId,
    p_approve: approve,
    p_note: note ?? null,
  });
}

/** Owner-only: remove an approved portrait from a leader. */
export function revokePortrait(leaderSlug: string) {
  return callRpc<{ ok?: boolean; error?: string }>("revoke_portrait", {
    p_leader_slug: leaderSlug,
  });
}

/**
 * Owner-only: set or clear a leader's underlight ("negative" portrait)
 * URL (migration 0015). Pass null/empty to clear it. The /admin
 * Underlight tab is the only caller; the RPC enforces owner server-side.
 */
export function setUnderlight(leaderSlug: string, underlightUrl: string | null) {
  return callRpc<{ ok?: boolean; error?: string }>("set_underlight", {
    p_leader_slug: leaderSlug,
    p_underlight_url: underlightUrl ?? null,
  });
}

/**
 * Owner-only: list every registered account (migration 0016). The
 * accounts table is self-read only by RLS, so the owner needs this
 * SECURITY DEFINER RPC. Emails are shown ONLY to the owner in /admin.
 */
export type AdminUser = {
  id: string;
  email: string;
  display_name: string;
  points: number;
  nominations: number;
  certified: boolean;
  revoked: boolean;
  is_owner: boolean;
  pro_until: string | null;
  supporter_tier: string | null;
  created_at: string;
};

export function listUsers() {
  return callRpc<AdminUser[] | { error?: string }>("list_users", {});
}

/**
 * Owner-only: change one user's points (= level), Certified, revoked
 * (ban), owner flag, or Pro time (migration 0016). Pass only the
 * fields to change; null = no change. p_pro_days: 0 = revoke Pro,
 * > 0 = grant/extend by that many days. The RPC refuses to change
 * the caller's own owner flag.
 */
export function adminSetUser(
  accountId: string,
  patch: {
    points?: number | null;
    certified?: boolean | null;
    revoked?: boolean | null;
    is_owner?: boolean | null;
    pro_days?: number | null;
  },
) {
  return callRpc<{ ok?: boolean; changed?: boolean; error?: string }>("admin_set_user", {
    p_account_id: accountId,
    p_points: patch.points ?? null,
    p_certified: patch.certified ?? null,
    p_revoked: patch.revoked ?? null,
    p_is_owner: patch.is_owner ?? null,
    p_pro_days: patch.pro_days ?? null,
  });
}

/**
 * Owner-only: change a leader's title/role (migration 0019).
 * Used from /admin when a Wikidata-derived role is wrong (e.g.
 * Huang Kunming came in as "member of the Politburo" instead of
 * "Party Secretary of Guangdong"). The RPC clears cached role
 * translations for the slug server-side, so other languages
 * re-translate from the new role instead of serving the old text.
 */
export function adminSetLeaderRole(slug: string, roleEn: string, roleZh: string) {
  return callRpc<{ ok?: boolean; changed?: boolean; error?: string }>("admin_set_leader_role", {
    p_slug: slug,
    p_role_en: roleEn,
    p_role_zh: roleZh,
  });
}

export function adminSetLeaderName(slug: string, nameZh: string) {
  return callRpc<{ ok?: boolean; changed?: boolean; error?: string }>("admin_set_leader_name", {
    p_slug: slug,
    p_name_zh: nameZh,
  });
}

/**
 * Owner-only: replace a leader's portrait directly (migration 0022).
 * Used by the /admin Portraits tab "Replace portrait" form — the
 * owner uploads a new 1200x1600 JPEG to the portraits bucket, then
 * this swaps leaders.photo_url / photo_license at once, no approval
 * queue. The old file stays in Storage, it just stops being shown.
 */
export function adminSetLeaderPhoto(slug: string, photoUrl: string, photoLicense: string | null) {
  return callRpc<{ ok?: boolean; changed?: boolean; error?: string }>("admin_set_leader_photo", {
    p_slug: slug,
    p_photo_url: photoUrl,
    p_photo_license: photoLicense,
  });
}

/**
 * Owner-only: community reports, one row per reported reason
 * (migration 0011). Already-hidden reasons are excluded server-side.
 * The RPC returns a JSONB array on success, or { error } when the
 * caller is not the owner — check for that object at the call site.
 */
export type ReportItem = {
  reason_id: string;
  post_text: string;
  stance: string;
  leader_slug: string | null;
  leader_name_en: string | null;
  author_name: string | null;
  author_device: string | null;
  report_count: number;
  report_reasons: string | null;
  latest: string;
};

export function listReports() {
  return callRpc<ReportItem[] | { error?: string }>("list_reports", {});
}

/** Owner-only: resolve a report — 'hide' hides the post (records one
 * 'B' violation against the AUTHOR, 3-strike auto-ban applies) or
 * 'dismiss' just clears the reports. Either way the report rows for
 * that reason are deleted. */
export function resolveReport(reasonId: string, action: "hide" | "dismiss") {
  return callRpc<{ ok?: boolean; error?: string }>("resolve_report", {
    p_reason_id: reasonId,
    p_action: action,
  });
}

/** Owner-only: banned devices, newest first (migration 0011). */
export type BannedDevice = {
  device_hash: string;
  reason: string | null;
  created_at: string;
};

export function listBannedDevices() {
  return callRpc<BannedDevice[] | { error?: string }>("list_banned_devices", {});
}

/** Owner-only: revoked accounts, newest first (migration 0011). */
export type RevokedAccount = {
  id: string;
  display_name: string;
  email: string;
  created_at: string;
};

export function listRevokedAccounts() {
  return callRpc<RevokedAccount[] | { error?: string }>("list_revoked_accounts", {});
}

/**
 * Owner-only: add one leader to the directory (migration 0012).
 * No git / seed / SQL needed — the row goes straight into the DB
 * leaders table (admin_added = true) and the DB-driven roster picks
 * it up. Dup check by slug OR wikidata_id.
 */
export function addLeader(args: {
  slug: string;
  nameEn: string;
  nameZh: string;
  countryCode: string;
  countryEn: string;
  countryZh: string;
  continent: string;
  roleEn: string;
  roleZh: string;
  wikidataId?: string | null;
  /** P18 Commons filename + license (migration 0021). When present
   * the leader shows the free Commons photo at once instead of
   * initials; when absent the row keeps photo NULL. */
  photoUrl?: string | null;
  photoLicense?: string | null;
}) {
  return callRpc<{ ok?: boolean; slug?: string; error?: string }>("add_leader", {
    p_slug: args.slug,
    p_name_en: args.nameEn,
    p_name_zh: args.nameZh,
    p_country_code: args.countryCode,
    p_country_en: args.countryEn,
    p_country_zh: args.countryZh,
    p_continent: args.continent,
    p_role_en: args.roleEn,
    p_role_zh: args.roleZh,
    p_wikidata_id: args.wikidataId ?? null,
    p_photo_url: args.photoUrl ?? null,
    p_photo_license: args.photoLicense ?? null,
  });
}

/**
 * Owner-only: approve a nomination AND add the figure to the
 * directory in one transaction (migration 0012). The +20 points and
 * certification still apply (review_nomination runs inside).
 */
export function approveNominationAndAdd(args: {
  nominationId: string;
  slug: string;
  /** English display name (migration 0017) — previously the RPC reused
   * the nomination's stored name, which is Chinese for figures with
   * no English label (e.g. Yao Huaming), breaking name_en/slug. */
  nameEn: string;
  nameZh: string;
  countryCode: string;
  countryEn: string;
  countryZh: string;
  continent: string;
  roleEn: string;
  roleZh: string;
  /** P18 Commons filename + license (migration 0021). */
  photoUrl?: string | null;
  photoLicense?: string | null;
}) {
  return callRpc<{ ok?: boolean; slug?: string; error?: string }>("approve_nomination_and_add", {
    p_nomination_id: args.nominationId,
    p_slug: args.slug,
    p_name_en: args.nameEn,
    p_name_zh: args.nameZh,
    p_country_code: args.countryCode,
    p_country_en: args.countryEn,
    p_country_zh: args.countryZh,
    p_continent: args.continent,
    p_role_en: args.roleEn,
    p_role_zh: args.roleZh,
    p_photo_url: args.photoUrl ?? null,
    p_photo_license: args.photoLicense ?? null,
  });
}

/** Owner-only: remove a leader from the directory (migration 0012).
 * Posts, votes, tags and rebuttals cascade with the leader row. */
export function removeLeader(slug: string) {
  return callRpc<{ ok?: boolean; error?: string }>("remove_leader", {
    p_slug: slug,
  });
}

/** Owner-only: admin activity log, newest 100 (migration 0012). */
export type ActivityItem = {
  id: string;
  kind: string;
  actor: string;
  summary: string;
  target_type: string | null;
  target_slug: string | null;
  created_at: string;
};

export function listActivity() {
  return callRpc<ActivityItem[] | { error?: string }>("list_activity", {});
}

/**
 * Owner-only: collapsed posts, newest 50 (migration 0013) — the
 * /admin Reviews queue. `text` is a 280-character excerpt.
 */
export type CollapsedReason = {
  id: string;
  leader_slug: string | null;
  leader_name_en: string | null;
  stance: string;
  text: string;
  collapse_label: string | null;
  created_at: string;
};

export function listCollapsedReasons() {
  return callRpc<CollapsedReason[] | { error?: string }>("list_collapsed_reasons", {});
}

/**
 * Owner-only: overturn an AI collapse (migration 0013) — or collapse
 * a post manually. Un-collapsing clears the label; collapsing keeps
 * the existing label. The decision is logged to admin_activity.
 */
export function setReasonCollapsed(reasonId: string, collapsed: boolean) {
  return callRpc<{ ok?: boolean; collapsed?: boolean; collapse_label?: string | null; error?: string }>("set_reason_collapsed", {
    p_reason_id: reasonId,
    p_collapsed: collapsed,
  });
}

/** Redeem 100 points for 30 days of Pro. */
export function redeemPro() {
  return callRpc<{ pro_until?: string; error?: string }>("redeem_pro", {});
}

/** On-demand translation of a reason, cached in the translations table. */
// Client-side cache validation (Li, 2026-12-08): the translations table
// holds poisoned rows from before the translate-function fix (Chinese
// text cached as a Hindi/Arabic translation, Korean cached as a
// Hindi/Arabic name). The Edge Function self-heals, but the client
// reads the cache directly and would return the poisoned value without
// ever calling the function. Validate here too; a bad cached value is
// treated as a miss so the function re-translates and overwrites it.
const isMostlyChinese = (text: string): boolean => {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const total = text.replace(/\s/g, "").length;
  return total > 0 && cjk / total > 0.3;
};
// Targets whose script legitimately uses CJK/kanji characters, so the
// isMostlyChinese cache-poison guard must NOT apply (Li, 2026-12-11):
// Japanese translations contain kanji and are kanji-heavy from a Chinese
// source — without this, valid cached Japanese was treated as poisoned.
const isKanjiScriptTarget = (code: string) =>
  code === "zh-CN" || code === "zh-TW" || code === "ja";
const isWrongScriptName = (text: string, lang: string): boolean => {
  const hangul = (text.match(/[\uac00-\ud7af]/g) || []).length;
  const kana = (text.match(/[\u3040-\u30ff]/g) || []).length;
  const total = text.replace(/\s/g, "").length;
  if (total === 0) return false;
  if (lang !== "ko" && hangul / total > 0.3) return true;
  if (lang !== "ja" && kana / total > 0.3) return true;
  return false;
};

export async function translateReason(
  reasonId: string,
  lang: string,
): Promise<RpcResult<{ text?: string; error?: string }>> {
  const client = requireBackend();
  // 1) Served from cache when a previous user already translated it.
  const { data: cached } = await client
    .from("translations")
    .select("text")
    .eq("target_type", "reason")
    .eq("target_id", reasonId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached?.text && !( !isKanjiScriptTarget(lang) && isMostlyChinese(cached.text) )) return { ok: true, data: { text: cached.text } };
  // 2) Otherwise ask the translate Edge Function. It needs a translation
  //    service key (see supabase/functions/translate). When the function
  //    is not deployed or no key is configured, this fails honestly and
  //    the UI says so — translations are never invented client-side.
  const { data, error } = await client.functions.invoke("translate", {
    body: { target_type: "reason", target_id: reasonId, lang },
  });
  if (error) {
    return {
      ok: false,
      error:
        "Translation service is not configured yet — the original text is shown above. No translation was invented.",
    };
  }
  return { ok: true, data: data as { text?: string } };
}

/**
 * On-demand translation of a leader's bio (title line under the
 * portrait), cached in the translations table (target_type 'role').
 * targetId is the leader slug for display, or the Wikidata QID for
 * the intake auto-translation (admin approve/add fills a missing
 * English role). Same honest failure as translateReason: when the
 * function is not deployed or has no key, the caller keeps the
 * original text — translations are never invented client-side.
 */
export async function translateRole(
  targetId: string,
  text: string,
  sourceLang: string,
  lang: string,
): Promise<RpcResult<{ text?: string; error?: string }>> {
  const client = requireBackend();
  // 1) Served from cache when a previous user already translated it.
  const { data: cached } = await client
    .from("translations")
    .select("text")
    .eq("target_type", "role")
    .eq("target_id", targetId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached?.text && !( !isKanjiScriptTarget(lang) && isMostlyChinese(cached.text) )) return { ok: true, data: { text: cached.text } };
  // 2) Otherwise ask the translate Edge Function.
  const { data, error } = await client.functions.invoke("translate", {
    body: { target_type: "role", target_id: targetId, lang, text, source_lang: sourceLang },
  });
  if (error) {
    return {
      ok: false,
      error:
        "Translation service is not configured yet — the original text is shown above. No translation was invented.",
    };
  }
  return { ok: true, data: data as { text?: string; error?: string } };
}

/**
 * Transliterate a leader's name into the current UI language (Li,
 * 2026-12-08: Korean UI shows Hangul names; Japanese UI shows kanji
 * with a katakana reading). Mirrors translateRole: cache-first in the
 * translations table (target_type "name", target_id = leader slug),
 * then the translate Edge Function. Returns an honest error when the
 * function is not deployed/configured — the caller then shows the
 * English name; a transliteration is never invented client-side.
 */
export async function translateName(
  targetId: string,
  text: string,
  sourceLang: string,
  lang: string,
): Promise<RpcResult<{ text?: string; error?: string }>> {
  const client = requireBackend();
  // 1) Served from cache when a previous user already transliterated it.
  const { data: cached } = await client
    .from("translations")
    .select("text")
    .eq("target_type", "name")
    .eq("target_id", targetId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached?.text && !isWrongScriptName(cached.text, lang)) return { ok: true, data: { text: cached.text } };
  // 2) Otherwise ask the translate Edge Function.
  const { data, error } = await client.functions.invoke("translate", {
    body: { target_type: "name", target_id: targetId, lang, text, source_lang: sourceLang },
  });
  if (error) {
    return {
      ok: false,
      error:
        "Translation service is not configured yet — the original name is shown. No transliteration was invented.",
    };
  }
  return { ok: true, data: data as { text?: string; error?: string } };
}

/**
 * On-demand translation of a short style tag into the current UI
 * language (Li, 2026-12-08: tags get a translate button). Mirrors
 * translateRole: cache-first in the translations table (target_type
 * "tag", target_id = tag uuid), then the translate Edge Function.
 * Returns an honest error when the function is not deployed or has
 * no key — the caller then keeps the original tag text; a translation
 * is never invented client-side.
 */
export async function translateTag(
  targetId: string,
  text: string,
  sourceLang: string,
  lang: string,
): Promise<RpcResult<{ text?: string; error?: string }>> {
  const client = requireBackend();
  // 1) Served from cache when a previous user already translated it.
  const { data: cached } = await client
    .from("translations")
    .select("text")
    .eq("target_type", "tag")
    .eq("target_id", targetId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached?.text && !( !isKanjiScriptTarget(lang) && isMostlyChinese(cached.text) )) return { ok: true, data: { text: cached.text } };
  // 2) Otherwise ask the translate Edge Function.
  const { data, error } = await client.functions.invoke("translate", {
    body: { target_type: "tag", target_id: targetId, lang, text, source_lang: sourceLang },
  });
  if (error) {
    return {
      ok: false,
      error:
        "Translation service is not configured yet — the original tag is shown. No translation was invented.",
    };
  }
  return { ok: true, data: data as { text?: string; error?: string } };
}

/**
 * AI moderation screen for a reason (layer 2, after the client keyword
 * screen in lib/moderation). Calls the `moderate` Edge Function
 * (see supabase/functions/moderate).
 * Returns { unavailable: true } when the function is not deployed or
 * has no API key (it answers 503) — the caller must then ALLOW the
 * post and let community review handle it. A missing key never blocks.
 */
export type ModerateResult =
  | { unavailable: true }
  | {
      unavailable: false;
      decision: "allow" | "block" | "needs_source";
      level: "ok" | "A" | "B" | "joke";
      message?: string;
      // The stance the AI judges the text actually argues — returned
      // for completeness. Null when the text makes no evaluative claim
      // (or the function is stale).
      detected_stance?: "positive" | "negative" | "neutral" | null;
      // Collapse label from the AI screen (present when the AI says the
      // post should publish collapsed + labeled). The client prefers the
      // AI's collapse value over its own keyword screen when present.
      collapse?: "unsubstantiated" | "vulgar" | "personal_attack" | "graphic" | null;
      // Hexagon auto-filing (Li, 2026-12-06): the 0–2 dimension codes
      // the AI judges the text actually argues about. The client maps
      // them to the display labels (Economy, Diplomacy, Leadership,
      // Public Trust, Social Policy, Communication) and stores them
      // with the post — unless the user picked dimensions manually,
      // in which case the manual picks win.
      dimensions?: string[];
      // Detected language (Li, 2026-12-09): the language the post text
      // is ACTUALLY written in, judged by the AI from the text itself.
      // The client stores this as the post's original_lang instead of
      // the UI language — otherwise a post written in English on the
      // Chinese UI is recorded as Chinese and never gets translated
      // on Chinese pages. Null when the function is stale.
      detected_lang?: string | null;
    };

export async function moderateReason(args: {
  text: string;
  stance?: "positive" | "negative";
  sourceUrl?: string | null;
  sourceType?: string | null;
  /** Leader slug for the audit trail (migration 0013): the moderate
   * function logs ONLY a block, and only when this slug
   * matches an existing leader. Collapses are logged by post_reason. */
  leaderSlug?: string | null;
}): Promise<ModerateResult> {
  const client = requireBackend();
  // 20s timeout (Li, 2026-12-07 — submit hung on "Posting…" 13+s):
  // functions.invoke has no timeout, so a stalled moderate call hung
  // the composer forever. On timeout, fail OPEN to the client screen
  // (same as a missing key — it never blocks a post); the late
  // response, if any, is ignored.
  const call = client.functions.invoke("moderate", {
    body: {
      action: "moderate",
      text: args.text,
      stance: args.stance ?? null,
      source_url: args.sourceUrl ?? null,
      source_type: args.sourceType ?? null,
      leader_slug: args.leaderSlug ?? null,
    },
  });
  const res = await Promise.race([
    call.then((r) => ({ done: true as const, r })),
    new Promise<{ done: false }>((resolve) => setTimeout(() => resolve({ done: false }), 20000)),
  ]);
  if (!res.done) return { unavailable: true };
  const { data, error } = res.r;
  if (error || !data || typeof data !== "object") return { unavailable: true };
  const d = data as { decision?: unknown; level?: unknown; message?: unknown; collapse?: unknown; detected_stance?: unknown; detected_lang?: unknown; dimensions?: unknown };
  // Only "allow", "block" and the legacy "needs_source" are valid
  // decisions (Li, 2026-12-08: the "mismatch" decision was removed —
  // a post is never refused for arguing the opposite stance).
  if (d.decision !== "allow" && d.decision !== "block" && d.decision !== "needs_source") {
    return { unavailable: true };
  }
  const collapse = ["unsubstantiated", "vulgar", "personal_attack", "graphic"].includes(d.collapse as string)
    ? (d.collapse as "unsubstantiated" | "vulgar" | "personal_attack" | "graphic")
    : null;
  const detected_stance = ["positive", "negative", "neutral"].includes(d.detected_stance as string)
    ? (d.detected_stance as "positive" | "negative" | "neutral")
    : null;
  // dimensions is the AI's hexagon auto-filing — validated against the
  // six codes and capped at 2 (a field the client does not pass through
  // never reaches the post). Empty when the AI filed none, or when the
  // function is stale.
  const dimensions = Array.isArray(d.dimensions)
    ? (d.dimensions as unknown[]).filter((x): x is string => typeof x === "string" && ["economy", "diplomacy", "leadership", "trust", "social", "communication"].includes(x)).slice(0, 2)
    : [];
  // detected_lang is the AI's judgment of the language the post text is
  // actually written in — validated as a BCP 47 code. Null when the
  // function is stale or the AI did not return one.
  const detected_lang = typeof d.detected_lang === "string" && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(d.detected_lang.trim())
    ? d.detected_lang.trim()
    : null;
  return {
    unavailable: false,
    decision: d.decision,
    level: d.level === "A" || d.level === "B" || d.level === "joke" ? d.level : "ok",
    message: typeof d.message === "string" ? d.message : undefined,
    detected_stance,
    detected_lang,
    collapse,
    dimensions,
  };
}

/**
 * AI pre-review for a portrait approval (Li, 2026-12-06). The OWNER's
 * client calls this BEFORE approve_portrait and only proceeds when it
 * passes. Calls the `review-portrait` Edge Function
 * (see supabase/functions/review-portrait): it fetches the Commons
 * image and asks gpt-4o (vision) to check likeness, uglification /
 * caricature, watermark / text, and fake news-scene background.
 * Returns { unavailable: true } when the function is not deployed or
 * has no API key (it answers 503) — the owner then reviews the
 * portrait manually; a missing key never blocks an approval.
 */
export type ReviewPortraitResult =
  | { unavailable: true }
  | {
      unavailable: false;
      pass: boolean;
      reasons: string[];
      /** True when the function auto-approved the suggestion on pass
       * (migration 0012 era): the portrait is live, no manual approve
       * needed. Only set when a suggestion_id was passed. */
      auto_approved?: boolean;
      /** Why no auto-approval happened despite a pass (e.g. the AI
       * was inconclusive) — the suggestion stays pending for the owner. */
      auto_note?: string;
      slug?: string;
    };

export async function reviewPortrait(
  fileUrl: string,
  leaderName: string,
  suggestionId?: string,
): Promise<ReviewPortraitResult> {
  const client = requireBackend();
  const { data, error } = await client.functions.invoke("review-portrait", {
    body: { file_url: fileUrl, leader_name: leaderName, suggestion_id: suggestionId || undefined },
  });
  if (error || !data || typeof data !== "object") return { unavailable: true };
  const d = data as { pass?: unknown; reasons?: unknown; auto_approved?: unknown; auto_note?: unknown; slug?: unknown };
  if (typeof d.pass !== "boolean") return { unavailable: true };
  const reasons = Array.isArray(d.reasons)
    ? d.reasons.filter((r) => typeof r === "string")
    : [];
  return {
    unavailable: false,
    pass: d.pass,
    reasons,
    auto_approved: d.auto_approved === true,
    auto_note: typeof d.auto_note === "string" ? d.auto_note : undefined,
    slug: typeof d.slug === "string" ? d.slug : undefined,
  };
}

/**
 * Ask the auto-review-nomination Edge Function to check a just-
 * submitted nomination (Li, 2026-12-07): clear cases (real human,
 * resolvable country, current office, Chinese name on Wikidata,
 * no duplicate) are approved AND added to the directory
 * automatically; anything ambiguous stays pending with an auto_note
 * for the owner. The function re-verifies everything server-side —
 * the client only passes the nomination id + QID. Fire-and-forget is
 * fine: on failure the nomination simply stays pending for manual
 * review in /admin.
 */
export type AutoReviewNominationResult =
  | { unavailable: true }
  | { unavailable: false; auto: boolean; slug?: string; reason?: string };

export async function autoReviewNomination(
  nominationId: string,
  qid: string,
): Promise<AutoReviewNominationResult> {
  const client = requireBackend();
  const { data, error } = await client.functions.invoke("auto-review-nomination", {
    body: { nomination_id: nominationId, wikidata_id: qid },
  });
  if (error || !data || typeof data !== "object") return { unavailable: true };
  const d = data as { ok?: unknown; auto?: unknown; slug?: unknown; reason?: unknown };
  if (d.ok !== true) return { unavailable: true };
  return {
    unavailable: false,
    auto: d.auto === true,
    slug: typeof d.slug === "string" ? d.slug : undefined,
    reason: typeof d.reason === "string" ? d.reason : undefined,
  };
}
