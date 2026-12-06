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

/** Post a reason. Server enforces uniqueness, length limits, ad token. */
export function postReason(args: {
  leaderSlug: string;
  stance: "positive" | "negative";
  text: string;
  originalLang: string;
  sourceUrl?: string | null;
  adToken?: string | null;
  deviceHash: string;
  rebuttingId?: string | null;
}) {
  return callRpc<{ id?: string; needs_source?: boolean; error?: string }>("post_reason", {
    p_leader_slug: args.leaderSlug,
    p_stance: args.stance,
    p_text: args.text,
    p_original_lang: args.originalLang,
    p_source_url: args.sourceUrl ?? null,
    p_ad_token: args.adToken ?? null,
    p_device_hash: args.deviceHash,
    p_rebutting_id: args.rebuttingId ?? null,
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
) {
  return callRpc<{ id?: string; error?: string }>("add_rebuttal", {
    p_reason_id: reasonId,
    p_kind: kind,
    p_text: text,
    p_device_hash: deviceHash,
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

/** Redeem 100 points for 30 days of Pro. */
export function redeemPro() {
  return callRpc<{ pro_until?: string; error?: string }>("redeem_pro", {});
}

/** On-demand translation of a reason, cached in the translations table. */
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
  if (cached?.text) return { ok: true, data: { text: cached.text } };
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
