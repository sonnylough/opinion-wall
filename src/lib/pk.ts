// Opinion Wall — weekly PK client helpers (Li, 2026-12-10).
//
// One PK per week: vote for ONE of the two leaders (one vote per
// device per event) and comment on the matchup. Event metadata lives
// in src/data/pk-events.ts (static); votes + comments live in
// Supabase (pk_votes / pk_comments, migration 0024).
//
// This file mirrors the existing reasons flow on purpose:
//   - char limit: same as posting (280 anon / 1000 member / 4000 pro).
//   - moderation: the same two layers as submitPost — the client
//     keyword screen (collapseFor) then the AI `moderate` function.
//     A direct violent threat is refused; anything else problematic
//     publishes collapsed + labeled, never deleted.
//   - device identity: getDeviceHash() (lib/device.ts) — the same id
//     the one-post-per-leader and endorsement limits use. No new
//     localStorage key is created (check-data.mjs forbids it).
//   - graceful degradation: when migration 0024 has not been run yet
//     the reads return empty and the vote/comment calls fail honestly;
//     the PK page still renders the matchup + leader ratings and says
//     voting is being set up.

import { getDeviceHash } from "./device";
import { collapseFor, type CollapseLabel } from "./moderation";
import {
  BACKEND_NOT_CONFIGURED,
  castPkVote,
  deletePkComment,
  moderateReason,
  postPkComment,
  supabase,
  type PkCommentRow,
  type PkVoteRow,
} from "./supabase";

export type { PkCommentRow, PkVoteRow };

/** Portrait URL for a leader: the DB photo wins, else the Commons file. */
export function pkPhotoUrl(
  leader: { photoFile?: string } | undefined,
  dbPhotoUrl: string | null | undefined,
): string | null {
  if (dbPhotoUrl) return dbPhotoUrl;
  const f = leader?.photoFile;
  if (!f) return null;
  if (/^https?:\/\//.test(f)) return f;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=250`;
}

export type PkCounts = { a: number; b: number; total: number };

export type PkState = {
  counts: PkCounts;
  /** The slug this device/account voted for in this event, if any. */
  myVote: string | null;
  /** True when the pk_votes / pk_comments tables exist and answer. */
  tablesReady: boolean;
};

/**
 * Load one event's vote counts + this device/account's own vote.
 * Returns tablesReady=false when the migration has not been run yet
 * (the query errors — a missing table must never read as "0 votes")
 * — the caller shows "voting is being set up".
 */
export async function loadPkState(
  eventSlug: string,
  leaderA: string,
  leaderB: string,
  myAccountId: string | null,
): Promise<PkState> {
  const empty: PkState = { counts: { a: 0, b: 0, total: 0 }, myVote: null, tablesReady: false };
  if (!supabase) return empty;
  let rows: PkVoteRow[];
  try {
    const { data, error } = await supabase
      .from("pk_votes")
      .select("event_slug, leader_slug, device_hash, account_id")
      .eq("event_slug", eventSlug)
      .limit(100000);
    if (error || !data) return empty;
    rows = data as PkVoteRow[];
  } catch {
    return empty;
  }
  const counts: PkCounts = { a: 0, b: 0, total: 0 };
  const deviceHash = getDeviceHash();
  let myVote: string | null = null;
  for (const r of rows) {
    if (r.leader_slug === leaderA) counts.a += 1;
    else if (r.leader_slug === leaderB) counts.b += 1;
    else continue;
    counts.total += 1;
    if (myAccountId && r.account_id === myAccountId) myVote = r.leader_slug;
    else if (!myAccountId && r.device_hash === deviceHash) myVote = r.leader_slug;
  }
  return { counts, myVote, tablesReady: true };
}

/** Vote counts as percentages (0/0 when there are no votes yet). */
export function pkShares(counts: PkCounts): { a: number; b: number } {
  if (counts.total === 0) return { a: 50, b: 50 };
  return {
    a: Math.round((counts.a / counts.total) * 100),
    b: 100 - Math.round((counts.a / counts.total) * 100),
  };
}

export type PkVoteResult =
  | { ok: true }
  | { ok: false; error: string; notReady?: boolean };

/** Cast this device/account's vote. One vote per device per event. */
export async function submitPkVote(
  eventSlug: string,
  leaderSlug: string,
): Promise<PkVoteResult> {
  if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
  const res = await castPkVote(eventSlug, leaderSlug, getDeviceHash());
  if (!res.ok) {
    // The RPC does not exist yet (migration 0024 not run) — Postgrest
    // answers "function not found". Treat any RPC failure as "not
    // ready" rather than inventing a vote.
    const msg = res.error || "";
    if (/could not find|does not exist|relation .* does not exist|PGRST/i.test(msg)) {
      return { ok: false, error: "PK voting is being set up — check back soon.", notReady: true };
    }
    return { ok: false, error: msg };
  }
  if (res.data?.error) {
    const e = res.data.error as string;
    if (e === "already_voted") {
      return { ok: false, error: "You already voted in this PK." };
    }
    if (e === "device_banned") {
      return {
        ok: false,
        error: "This device has been banned for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner.",
      };
    }
    if (e === "account_revoked") {
      return {
        ok: false,
        error: "This account has been suspended for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner.",
      };
    }
    if (e === "event_not_live") {
      return { ok: false, error: "Voting for this PK is not open right now." };
    }
    return { ok: false, error: e };
  }
  if (res.data?.already_voted) {
    return { ok: false, error: "You already voted in this PK." };
  }
  return { ok: true };
}

/**
 * Load one event's comments, newest first. Empty when the backend is
 * absent or the table does not exist yet (migration 0024 not run) —
 * the comment form then fails honestly on submit instead.
 */
export async function loadPkComments(eventSlug: string): Promise<PkCommentRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("pk_comments")
      .select("id, event_slug, leader_slug, account_id, device_hash, text, original_lang, collapsed, collapse_label, created_at")
      .eq("event_slug", eventSlug)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error || !data) return [];
    return data as PkCommentRow[];
  } catch {
    return [];
  }
}

export type PkCommentResult =
  | { ok: true; id?: string; collapsed?: boolean }
  | { ok: false; error: string; notReady?: boolean };

/**
 * Post a comment on a PK matchup. Same moderation as posting a reason:
 * client keyword screen, then the AI moderate function. A direct
 * violent threat is refused; anything else problematic publishes
 * collapsed + labeled. `side` is the leader the commenter backs
 * (optional — a comment on the matchup need not pick a side).
 * `charLimit` / `lang` / `isLoggedIn` come from the store (useApp).
 */
export async function submitPkComment(args: {
  eventSlug: string;
  side?: string | null;
  text: string;
  charLimit: number;
  lang: string;
  isLoggedIn: boolean;
}): Promise<PkCommentResult> {
  const trimmed = args.text.trim();
  if (trimmed.length < 10) return { ok: false, error: "Please write at least 10 characters." };
  if (trimmed.length > args.charLimit) {
    return { ok: false, error: `Comments are limited to ${args.charLimit} characters for your account.` };
  }
  // Layer 1: client keyword screen (same as reasons — only a direct
  // violent threat is refused here).
  const screen = collapseFor(trimmed, false);
  if (screen.level === "block") return { ok: false, error: screen.message || "This comment was blocked by moderation." };
  let collapseLabel: CollapseLabel | null = screen.collapseLabel ?? null;
  if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
  // Layer 2: AI moderation (same as reasons — unavailable never blocks).
  const ai = await moderateReason({ text: trimmed });
  if (!ai.unavailable) {
    if (ai.decision === "block") {
      return { ok: false, error: ai.message || "This comment was blocked by moderation." };
    }
    if (ai.collapse) collapseLabel = ai.collapse;
  }
  const originalLang = (!ai.unavailable && ai.detected_lang) ? ai.detected_lang : args.lang;
  const res = await postPkComment({
    eventSlug: args.eventSlug,
    leaderSlug: args.side ?? null,
    text: trimmed,
    originalLang,
    deviceHash: getDeviceHash(),
    collapseLabel,
  });
  if (!res.ok) {
    const msg = res.error || "";
    if (/could not find|does not exist|relation .* does not exist|PGRST/i.test(msg)) {
      return { ok: false, error: "PK comments are being set up — check back soon.", notReady: true };
    }
    return { ok: false, error: msg };
  }
  if (res.data?.error) {
    const e = res.data.error as string;
    if (e === "device_banned") {
      return {
        ok: false,
        error: "This device has been banned for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner.",
      };
    }
    if (e === "account_revoked") {
      return {
        ok: false,
        error: "This account has been suspended for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner.",
      };
    }
    if (e === "already_commented") {
      return { ok: false, error: "This device has already commented on this PK. One comment per device per event." };
    }
    return { ok: false, error: e };
  }
  return { ok: true, id: res.data?.id as string | undefined, collapsed: res.data?.collapsed };
}

/** Delete your own PK comment (the RPC checks the device matches). */
export async function removePkComment(commentId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
  const res = await deletePkComment(commentId, getDeviceHash());
  if (!res.ok) return { ok: false, error: res.error || "Could not delete the comment." };
  if (res.data?.error) return { ok: false, error: res.data.error };
  return { ok: true };
}
