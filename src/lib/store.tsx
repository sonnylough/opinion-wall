// Opinion Wall — client state, backed by Supabase.
// Auth is real Supabase Auth (email + password). Posts, votes,
// follow-ups, tags, reports, nominations, points and Pro redemption all
// live in Supabase tables / RPC functions (see supabase/schema.sql).
// The ONLY localStorage keys on this site are documented in lib/device.ts:
// device identity (ow_device) and UI language (ow_lang). Nothing else
// is stored locally: no accounts, no posts, no votes, no tokens.
// When Supabase env vars are missing, the site renders the static seed
// roster with empty walls and every write action explains honestly that
// the backend is not connected yet — it never invents data.

"use client";

import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from "react";
import { LangCode, getDict, Dict, RTL_LANGS } from "./i18n";
import { Leader, displayTitleEn, displayTitleZh, LEADERS, leaderFromDbRow } from "@/data/leaders";
import { LEADER_ROSTER_FIELDS } from "@/lib/roster-fields";
import { toTraditional } from "@/lib/zh-tw";
import { TW_NAMES } from "@/data/nameZhTW";
import {
  supabase, isBackendConfigured, BACKEND_NOT_CONFIGURED, ADS_DISABLED,
  startAdWatch as rpcStartAdWatch, issueAdToken as rpcIssueAdToken,
  checkRegistrationLimit, logRegistration, postReason, toggleEndorsement,
  editReason as rpcEditReason, deleteReason as rpcDeleteReason,
  addRebuttal as rpcAddRebuttal, reportReason as rpcReportReason,
  recordViolation as rpcRecordViolation, isDeviceBanned, isAccountRevoked,
  addTag as rpcAddTag, voteTag as rpcVoteTag, submitNomination as rpcSubmitNomination,
  suggestPortrait as rpcSuggestPortrait, redeemPro as rpcRedeemPro,
  translateReason, moderateReason,
} from "./supabase";
import { getDeviceHash, loadLang, saveLang, getDisplayName, setDisplayName, clearSupabaseSession } from "./device";
import { randomDisplayName, fallbackDisplayName, nameLangForText, nameFitsText } from "./names";
import { collapseFor, isDisposableEmail } from "./moderation";
import type { CollapseLabel } from "./moderation";

export type Post = {
  id: string;
  leaderSlug: string;
  stance: "positive" | "negative";
  text: string;
  author: string;
  anonymous: boolean;
  likes: number;
  dislikes: number;
  myVote: 0 | 1 | -1;
  createdAt: number;
  sourceUrl?: string;
  sourceRequested?: boolean;
  // Collapse + label (Li, 2026-12-06): a problematic post is published
  // collapsed and labeled (like X sensitive content), not deleted. Only
  // a direct violent threat is refused. collapseLabel is one of
  // 'unsubstantiated' | 'vulgar' | 'personal_attack' | 'graphic'.
  collapsed?: boolean;
  collapseLabel?: CollapseLabel | null;
  // Hidden posts (set by the owner, e.g. via SQL/admin) are excluded
  // from the wall lists (filtered in loadLeaderData / loadMyPosts);
  // the row is kept for owner review.
  hidden?: boolean;
  // Edit/delete your own posts (Li, 2026-12-06): editedAt is set on every
  // successful edit (shown as a small "Edited" marker); isMine is true
  // only for the post's owner (account_id = current user, or — for an
  // anonymous post — device_hash = this device).
  editedAt?: number;
  isMine?: boolean;
  // Quote-Rebuttal: true when this post rebutted another post whose
  // target has since been deleted — the card renders "Original post
  // deleted" instead of the quote header.
  rebuttingDeleted?: boolean;
  // Quote-Rebuttal (Li, 2026-12-06): the reason this post directly rebuts.
  // Present only on cross-camp rebuttals; the post itself lives in the
  // OPPOSITE wall from its target and counts as 1 vote on its own side.
  rebuttingId?: string;
  // Session-only extras from the composer (not stored in the DB: the
  // reasons table has no columns for them — see PostComposer).
  sourceType?: string;
  dims?: string[];
};

/**
 * Live vote units for a list of posts (the single definition used by the
 * homepage cards, the detail PROS/CONS bar and the radar, so they can
 * never disagree). One post = 1 vote on its side; a like on a post adds
 * a vote to that post's side; a dislike adds a vote to the other side.
 * Static seed pros/cons are never used here.
 */
export function votesFromPosts(list: Post[]): { pos: number; neg: number } {
  let pos = 0;
  let neg = 0;
  for (const p of list) {
    if (p.stance === "positive") {
      pos += 1 + p.likes;
      neg += p.dislikes;
    } else {
      neg += 1 + p.likes;
      pos += p.dislikes;
    }
  }
  return { pos, neg };
}

/** Live vote units per radar dimension, keyed by the English dim label. */
export type DimVotes = Record<string, { pos: number; neg: number }>;

/**
 * Per-dimension vote units (Li, 2026-12-06: opponents can attack one
 * dimension — e.g. bad diplomacy pulls only Diplomacy down, not the
 * whole hexagon). Same per-post math as votesFromPosts; a post tagged
 * with 2 dimensions argues about both, so its full contribution counts
 * toward each. Dimensions with no tagged posts stay neutral (50).
 */
export function dimVotesFromPosts(list: Post[]): DimVotes {
  const out: DimVotes = {};
  for (const p of list) {
    if (!p.dims || p.dims.length === 0) continue;
    const pPos = p.stance === "positive" ? 1 + p.likes : p.dislikes;
    const pNeg = p.stance === "positive" ? p.dislikes : 1 + p.likes;
    for (const d of p.dims) {
      const cur = out[d] ?? { pos: 0, neg: 0 };
      cur.pos += pPos;
      cur.neg += pNeg;
      out[d] = cur;
    }
  }
  return out;
}

/** Live vote units for one leader, from the board-counts fetch. */
export type BoardCount = { pos: number; neg: number };

export type Rebuttal = {
  id: string;
  reasonId: string;
  kind: "support" | "rebuttal";
  text: string;
  author: string;
  anonymous: boolean;
  createdAt: number;
};

export type TagItem = {
  id: string;
  leaderSlug: string;
  label: string;
  // The tag as written (original language). `label` above is the
  // display label: the per-language translation from tags.labels when
  // one exists, otherwise the original. The translate button (Li,
  // 2026-12-08) translates from `originalLabel` so it never
  // re-translates an already-translated display label.
  originalLabel: string;
  lang: string;
  votes: number;
  votedByMe: boolean;
  gold: boolean;
};

export type PointsEvent = {
  id: string;
  kind: string;
  points: number;
  createdAt: number;
};

export type Account = {
  id: string;
  name: string;
  email: string;
  points: number;
  nominations: number;
  certified: boolean;
  xp: number;
  createdAt: number;
  proUntil: string | null;
  supporterTier: string | null;
  // Site owner (accounts.is_owner) — the review page and the header
  // "Review portraits" link are owner-only (Li, 2026-12-07).
  isOwner: boolean;
};

export type SubmitResult = {
  ok: boolean;
  error?: string;
  needsSource?: boolean;
};

type Ctx = {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  dict: Dict;
  t: (k: keyof Dict) => string;
  backendConfigured: boolean;
  authReady: boolean;
  user: Account | null;
  register: (name: string, email: string, password: string, captchaToken?: string) => Promise<{ error: string | null; needsEmailConfirmation?: boolean }>;
  login: (email: string, password: string, captchaToken?: string) => Promise<string | null>;
  logout: () => void;
  posts: Post[];
  myPosts: Post[];
  rebuttals: Rebuttal[];
  tags: TagItem[];
  pointsEvents: PointsEvent[];
  loadLeaderData: (slug: string) => Promise<void>;
  leaderDbReady: Record<string, boolean>;
  /** DB portrait per leader slug (photo_url / photo_license / photo_contributor from the leaders row). Only AI-generated portraits are displayed from it. underlightUrl is the owner-uploaded bottom-lit "negative" portrait (migration 0015); NULL = CSS underlight instead. */
  leaderPhotos: Record<string, { photoUrl: string | null; photoLicense: string | null; photoContributor: string | null; underlightUrl: string | null }>;
  /** Live vote units per leader slug (homepage board). Empty = no votes. */
  boardCounts: Record<string, BoardCount>;
  loadBoardCounts: () => Promise<void>;
  /** D02 (2026-12-10): snapshot flags — the board must never present a
      0-vote state for data that simply hasn't loaded yet. boardCounts
      is only trustworthy once boardCountsLoaded; boardCountsUpdatedAt
      is the wall-clock time that snapshot was fetched (cache-refresh
      basis). dbLeadersLoaded means the merged roster is complete.
      leaderWallLoaded[slug] means that leader's wall (reasons +
      endorsements + rebuttals + tags) has finished loading. */
  boardCountsLoaded: boolean;
  boardCountsFailed: boolean;
  boardCountsUpdatedAt: number | null;
  dbLeadersLoaded: boolean;
  leaderWallLoaded: Record<string, boolean>;
  /** D02: the wall fetch failed (not merely empty) — the detail page
      shows a retry instead of a 0-post wall. */
  leaderWallFailed: Record<string, boolean>;
  /** Batch-fetch DB portraits (photo_url / license / contributor) for the
      given slugs and merge them into leaderPhotos. Used by the homepage
      so approved AI portraits show on the cards, not only on detail
      pages (Li, 2026-12-07: approved Metsola portrait was missing from
      the homepage). Slugs already fetched are skipped. */
  loadLeaderPhotos: (slugs: string[]) => Promise<void>;
  /** Re-fetch one leader's photo record after the owner changes it in /admin. */
  refreshLeaderPhoto: (slug: string) => Promise<void>;
  /**
   * Merged roster (Li, 2026-12-07): the static seed roster PLUS any
   * leaders added from the site (admin add / approve-and-add /
   * auto-review) that live only in the DB leaders table. DB rows whose
   * slug is already static are skipped (the seed upserts the static
   * roster into the DB too). Falls back to the static roster alone
   * when the DB load fails or returns nothing.
   */
  allLeaders: Leader[];
  /** Fetch the DB leaders table once (roster fields). Called on app
   * init; call again after an admin add so the merged roster refreshes
   * without a reload. */
  loadDbLeaders: () => Promise<void>;
  submitPost: (leader: Leader, stance: "positive" | "negative", text: string, sourceUrl?: string, adToken?: string | null, opts?: { displayName?: string; sourceType?: string; dims?: string[]; rebuttingId?: string }) => Promise<SubmitResult>;
  editPost: (reasonId: string, stance: "positive" | "negative", text: string, sourceUrl?: string, sourceType?: string, leaderSlug?: string) => Promise<SubmitResult>;
  deletePost: (reasonId: string) => Promise<SubmitResult>;
  vote: (postId: string, dir: 1 | -1) => Promise<string | null>;
  addRebuttalTo: (reasonId: string, kind: "support" | "rebuttal", text: string) => Promise<string | null>;
  reportPost: (reasonId: string, reason: string) => Promise<string | null>;
  addTagTo: (leaderSlug: string, label: string) => Promise<string | null>;
  voteTagById: (tagId: string) => Promise<string | null>;
  submitNominationTo: (name: string, wikiUrl?: string, wikidataId?: string) => Promise<{ error: string | null; id?: string }>;
  suggestPortraitTo: (leaderSlug: string, photoFile: string, license: string) => Promise<{ error: string | null; id?: string }>;
  redeemProPoints: () => Promise<{ ok: boolean; error?: string; proUntil?: string }>;
  translatePostText: (postId: string) => Promise<{ text?: string; error?: string }>;
  translations: Record<string, string>;
  startAdWatch: (leaderSlug: string) => Promise<string | null>;
  finishAdWatch: (watchId: string) => Promise<string | null>;
  charLimit: () => number;
  isPro: () => boolean;
  refreshProfile: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

const POST_LIMIT_ANON = 280;
const POST_LIMIT_MEMBER = 1000;
const POST_LIMIT_PRO = 4000;

// AI hexagon auto-filing (Li, 2026-12-06): the moderate function
// returns dimension CODES (economy, diplomacy, leadership, trust,
// social, communication); posts store the DISPLAY labels (the same
// values the composer checkboxes use, from RADAR_DIMS). The client
// maps codes to labels here before passing them to post_reason.
const AI_DIMENSION_LABELS: Record<string, string> = {
  economy: "Economy",
  diplomacy: "Diplomacy",
  leadership: "Leadership",
  trust: "Public Trust",
  social: "Social Policy",
  communication: "Communication",
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");
  const [user, setUser] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [rebuttals, setRebuttals] = useState<Rebuttal[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [pointsEvents, setPointsEvents] = useState<PointsEvent[]>([]);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [leaderDbReady, setLeaderDbReady] = useState<Record<string, boolean>>({});
  const [leaderPhotos, setLeaderPhotos] = useState<Record<string, { photoUrl: string | null; photoLicense: string | null; photoContributor: string | null; underlightUrl: string | null }>>({});
  /** DB leaders table, fetched once on app init (Li, 2026-12-07:
   * the directory no longer lives only in leaders.ts — leaders
   * added from /admin or by auto-review live in the DB). Empty /
   * failed load means the merged roster is the static roster alone. */
  const [dbLeaders, setDbLeaders] = useState<Leader[]>([]);
  const dbLeadersFetchStarted = useRef(false);
  const [dbLeadersLoaded, setDbLeadersLoaded] = useState(false);
  const [boardCounts, setBoardCounts] = useState<Record<string, BoardCount>>({});
  // D02 (2026-12-10): snapshot flags — see Ctx.
  const [boardCountsLoaded, setBoardCountsLoaded] = useState(false);
  const [boardCountsFailed, setBoardCountsFailed] = useState(false);
  const [boardCountsUpdatedAt, setBoardCountsUpdatedAt] = useState<number | null>(null);
  const [leaderWallLoaded, setLeaderWallLoaded] = useState<Record<string, boolean>>({});
  const [leaderWallFailed, setLeaderWallFailed] = useState<Record<string, boolean>>({});
  const boardCountsInflight = useRef<Promise<void> | null>(null);
  const leaderIds = useRef<Record<string, string>>({});
  // In-flight dedup only (Li, 2026-12-08): leader wall data is re-fetched
  // on every detail-page mount, never cached for the session. The old
  // loadedLeaders Set froze a leader's votes at first visit, so the
  // detail page could show 0 votes (no lighting) while the homepage
  // board — re-fetched on every mount — showed the current negative
  // filter (Metsola, 2026-12-08).
  const leaderDataInflight = useRef<Map<string, Promise<void>>>(new Map());

  // --- language -----------------------------------------------------------
  useEffect(() => {
    const saved = loadLang("en");
    setLangState((Object.keys(getDict("en")).length ? saved : "en") as LangCode);
  }, []);

  const setLang = useCallback((l: LangCode) => {
    setLangState(l);
    saveLang(l);
    try {
      document.documentElement.lang = l;
      document.documentElement.dir = RTL_LANGS.includes(l) ? "rtl" : "ltr";
    } catch { /* noop */ }
  }, []);

  const dict = useMemo(() => getDict(lang), [lang]);
  const t = useCallback((k: keyof Dict) => dict[k], [dict]);

  // --- profile ------------------------------------------------------------
  // Guard against a stale async profile load restoring the user after
  // logout: the DB fetch is async, so by the time it returns the user
  // may have logged out. Only set state when the live session still
  // belongs to this user.
  const loadProfile = useCallback(async (userId: string, email: string, displayName: string) => {
    if (!supabase) return null;
    const client = supabase;
    const sessionStillThisUser = async () => {
      const { data: { session } } = await client.auth.getSession();
      return !!session?.user && session.user.id === userId;
    };
    const { data } = await client.from("accounts").select("*").eq("id", userId).maybeSingle();
    if (data) {
      if (!(await sessionStillThisUser())) return null;
      const acc: Account = {
        id: data.id, name: data.display_name, email: data.email,
        points: data.points ?? 0, nominations: data.nominations ?? 0,
        certified: !!data.certified, xp: data.xp ?? 0,
        createdAt: new Date(data.created_at).getTime(),
        proUntil: data.pro_until ?? null, supporterTier: data.supporter_tier ?? null,
        isOwner: !!data.is_owner,
      };
      setUser(acc);
      return acc;
    }
    // First login after signup: create the profile row (id = auth user id).
    const { data: inserted, error } = await client.from("accounts").upsert({
      id: userId, email, display_name: displayName || email.split("@")[0],
      points: 0, nominations: 0, certified: false, xp: 0,
    }).select("*").single();
    if (error || !inserted) return null;
    if (!(await sessionStillThisUser())) return null;
    const acc: Account = {
      id: inserted.id, name: inserted.display_name, email: inserted.email,
      points: 0, nominations: 0, certified: false, xp: 0,
      createdAt: new Date(inserted.created_at).getTime(),
      proUntil: inserted.pro_until ?? null, supporterTier: inserted.supporter_tier ?? null,
      isOwner: false,
    };
    setUser(acc);
    return acc;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    await loadProfile(
      session.user.id,
      session.user.email || "",
      (session.user.user_metadata?.display_name as string) || "",
    );
    const { data: events } = await supabase
      .from("contribution_events")
      .select("*")
      .eq("account_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    setPointsEvents((events || []).map((e) => ({
      id: e.id, kind: e.kind, points: e.points,
      createdAt: new Date(e.created_at).getTime(),
    })));
  }, [loadProfile]);

  // --- auth lifecycle ------------------------------------------------------
  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let alive = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!alive) return;
      if (session?.user) {
        await loadProfile(
          session.user.id,
          session.user.email || "",
          (session.user.user_metadata?.display_name as string) || "",
        );
      }
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!alive) return;
      if (session?.user) {
        await loadProfile(
          session.user.id,
          session.user.email || "",
          (session.user.user_metadata?.display_name as string) || "",
        );
      } else {
        setUser(null);
        setMyPosts([]);
        setPointsEvents([]);
      }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const isPro = useCallback(() => {
    if (!user) return false;
    if (user.supporterTier === "pro" || user.supporterTier === "supporter") return true;
    if (user.proUntil) return new Date(user.proUntil).getTime() > Date.now();
    return false;
  }, [user]);

  const charLimit = useCallback(() => {
    if (!user) return POST_LIMIT_ANON;
    return isPro() ? POST_LIMIT_PRO : POST_LIMIT_MEMBER;
  }, [user, isPro]);

  // --- register / login / logout -------------------------------------------
  // D01 (2026-12-10): never surface Supabase's raw auth error strings
  // (e.g. "captcha protection: request disallowed (no captcha_token
  // found)"). Map known failures to actionable plain-English messages;
  // anything unknown becomes a generic retry message.
  const mapAuthError = (message: string): string => {
    const m = message.toLowerCase();
    if (m.includes("captcha")) return "The security check didn't complete. Please wait a moment and try again.";
    if (m.includes("invalid login credentials")) return "Incorrect email or password. Please try again.";
    if (m.includes("email not confirmed")) return "Please confirm your email first — check your inbox for the confirmation link.";
    if (m.includes("too many requests") || m.includes("rate limit")) return "Too many attempts. Please wait a bit and try again.";
    if (m.includes("user already registered")) return "An account with this email already exists. Try logging in instead.";
    return "Sign-in failed. Please try again.";
  };

  const register = useCallback(async (name: string, email: string, password: string, captchaToken?: string) => {
    const em = email.trim().toLowerCase();
    if (!name.trim()) return { error: "Name is required." };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return { error: "Enter a valid email." };
    if (isDisposableEmail(em)) return { error: "Disposable / temporary email addresses are not allowed. Please use a permanent email address." };
    if (password.length < 6) return { error: "Password must be at least 6 characters." };
    if (!supabase) return { error: BACKEND_NOT_CONFIGURED };
    const deviceHash = getDeviceHash();
    const limit = await checkRegistrationLimit(deviceHash);
    if (!limit.ok) return { error: limit.error };
    if (typeof limit.data === "number" && limit.data >= 2) {
      return { error: "This device has already registered 2 accounts in the last 24 hours. Please try again tomorrow." };
    }
    const { data, error } = await supabase.auth.signUp({
      email: em,
      password,
      options: {
        data: { display_name: name.trim() },
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) return { error: mapAuthError(error.message) };
    await logRegistration(deviceHash, em);
    if (data.session?.user) {
      await loadProfile(data.session.user.id, em, name.trim());
      return { error: null };
    }
    // Email confirmation is enabled in Supabase: no session until the
    // user clicks the confirmation link. Not an error — say so plainly.
    return { error: null, needsEmailConfirmation: true };
  }, [loadProfile]);

  const login = useCallback(async (email: string, password: string, captchaToken?: string) => {
    const em = email.trim().toLowerCase();
    // D01 (2026-12-10): client-side pre-validation — never send an auth
    // request with empty / malformed fields.
    if (!em) return "Enter your email address.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return "Enter a valid email address.";
    if (!password) return "Enter your password.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const { data, error } = await supabase.auth.signInWithPassword({
      email: em,
      password,
      options: { ...(captchaToken ? { captchaToken } : {}) },
    });
    if (error) return mapAuthError(error.message);
    if (data.user) {
      // 3-strike ban (Li, 2026-12-06): a banned device or a revoked
      // account is signed straight back out — a banned user never stays
      // logged in, even if the password was right.
      const deviceBanned = await isDeviceBanned(getDeviceHash());
      const accountRevoked = await isAccountRevoked();
      if (deviceBanned || accountRevoked) {
        if (supabase) await supabase.auth.signOut();
        return accountRevoked
          ? "This account has been suspended for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner."
          : "This device has been banned for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner.";
      }
      await loadProfile(
        data.user.id,
        data.user.email || em,
        (data.user.user_metadata?.display_name as string) || "",
      );
    }
    return null;
  }, [loadProfile]);

  const logout = useCallback(() => {
    setUser(null);
    setMyPosts([]);
    setPointsEvents([]);
    if (supabase) void supabase.auth.signOut().catch(() => undefined);
    // Belt-and-suspenders: synchronously drop this origin's Supabase session
    // so a getSession() racing the async signOut cannot restore the user.
    clearSupabaseSession();
  }, []);

  // --- board counts (homepage: live votes for all leaders) --------------
  // One bulk fetch of published reasons + endorsements, reduced to
  // vote units per leader slug (same definition as votesFromPosts).
  // Static seed pros/cons are never read here. With an empty DB (or no
  // backend) the map stays empty and every card shows Score 0 /
  // "No votes yet". Concurrent calls are deduped; each homepage mount
  // refetches so counts are fresh after posting elsewhere.
  const loadBoardCounts = useCallback(async () => {
    // D02: no backend = counts are unknown, not zero.
    if (!supabase) { setBoardCountsFailed(true); return; }
    if (boardCountsInflight.current) return boardCountsInflight.current;
    const p = (async () => {
      const { data: leaderRows, error: leadersError } = await supabase.from("leaders").select("id, slug").limit(1000);
      if (leadersError) { setBoardCountsFailed(true); return; }
      const idToSlug = new Map((leaderRows || []).map((r) => [r.id as string, r.slug as string]));
      const { data: reasons, error: reasonsError } = await supabase
        .from("reasons")
        .select("id, leader_id, stance")
        .eq("status", "published")
        .limit(10000);
      if (reasonsError) { setBoardCountsFailed(true); return; }
      const reasonMap = new Map<string, { slug: string; stance: string }>();
      const counts: Record<string, BoardCount> = {};
      const bump = (slug: string, pos: number, neg: number) => {
        const c = counts[slug] ?? { pos: 0, neg: 0 };
        c.pos += pos;
        c.neg += neg;
        counts[slug] = c;
      };
      for (const r of reasons || []) {
        const slug = idToSlug.get(r.leader_id as string);
        if (!slug) continue;
        reasonMap.set(r.id as string, { slug, stance: r.stance as string });
        if (r.stance === "positive") bump(slug, 1, 0);
        else bump(slug, 0, 1);
      }
      const { data: ends, error: endsError } = await supabase
        .from("endorsements")
        .select("reason_id, dir")
        .limit(20000);
      if (endsError) { setBoardCountsFailed(true); return; }
      for (const e of ends || []) {
        const m = reasonMap.get(e.reason_id as string);
        if (!m) continue;
        if (m.stance === "positive") {
          if (e.dir === 1) bump(m.slug, 1, 0);
          else bump(m.slug, 0, 1);
        } else {
          if (e.dir === 1) bump(m.slug, 0, 1);
          else bump(m.slug, 1, 0);
        }
      }
      setBoardCounts(counts);
      // D02: the counts + roster the user sees are one snapshot —
      // record when it was fetched.
      setBoardCountsUpdatedAt(Date.now());
      setBoardCountsLoaded(true);
      setBoardCountsFailed(false);
    })();
    boardCountsInflight.current = p;
    try { await p; } finally { boardCountsInflight.current = null; }
  }, []);

  // --- leader data (reasons / votes / follow-ups / tags) -------------------
  // DB portraits fetched for the homepage (see loadLeaderPhotos).
  const leaderPhotosFetched = useRef<Set<string>>(new Set());
  const loadLeaderPhotos = useCallback(async (slugs: string[]) => {
    if (!supabase) return;
    const missing = slugs.filter((s) => !leaderPhotosFetched.current.has(s));
    if (missing.length === 0) return;
    missing.forEach((s) => leaderPhotosFetched.current.add(s));
    const { data: rows } = await supabase
      .from("leaders")
      .select("slug, photo_url, photo_license, photo_contributor, underlight_url")
      .in("slug", missing);
    if (!rows) return;
    setLeaderPhotos((m) => {
      const next = { ...m };
      for (const r of rows) {
        next[r.slug as string] = {
          photoUrl: (r.photo_url as string | null) ?? null,
          photoLicense: (r.photo_license as string | null) ?? null,
          photoContributor: (r.photo_contributor as string | null) ?? null,
          underlightUrl: (r.underlight_url as string | null) ?? null,
        };
      }
      return next;
    });
  }, []);

  /** Re-fetch one leader's photo record (photo + underlight) after the
      owner changes it in /admin: loadLeaderPhotos skips already-fetched
      slugs, so clear the flag first. */
  const refreshLeaderPhoto = useCallback(async (slug: string) => {
    leaderPhotosFetched.current.delete(slug);
    await loadLeaderPhotos([slug]);
  }, [loadLeaderPhotos]);

  /** DB-driven roster (Li, 2026-12-07): fetch the whole leaders
   * table once; static rows are seeded into it too, so the merged
   * roster skips any DB row whose slug is already static. */
  const loadDbLeaders = useCallback(async () => {
    // D02: no backend — the static roster IS the complete roster.
    if (!supabase) { setDbLeadersLoaded(true); return; }
    let rows: Array<Record<string, unknown>> | null = null;
    try {
      const res = await supabase
        .from("leaders")
        .select(LEADER_ROSTER_FIELDS)
        .order("created_at", { ascending: true })
        .limit(2000);
      rows = res.data;
    } catch {
      // Network/DB failure: fall back to the static roster below.
      setDbLeadersLoaded(true);
      return;
    }
    // D02: empty result is a completed load (static fallback), not a
    // pending one — the roster count shown must be from one snapshot.
    if (!rows || rows.length === 0) { setDbLeadersLoaded(true); return; }
    // Keep ALL DB rows, including ones for static-roster slugs. The
    // DB is seeded from the static roster, so roles match unless an
    // admin edit (migration 0019) changed one — allLeaders below lets
    // the DB role win for those slugs, so /admin role edits show live.
    setDbLeaders(rows
      .map((r) => leaderFromDbRow({
        slug: r.slug as string,
        name_en: r.name_en as string,
        name_zh: r.name_zh as string | null,
        country_code: r.country_code as string,
        country_en: r.country_en as string,
        country_zh: r.country_zh as string | null,
        continent: r.continent as string,
        role_en: r.role_en as string,
        role_zh: r.role_zh as string | null,
        photo_url: r.photo_url as string | null,
        created_at: r.created_at as string | null,
      })));
    setDbLeadersLoaded(true);
  }, []);

  // DB rows override the role AND Chinese-name fields of a static
  // leader (an /admin role edit, migration 0019, or a Chinese-name
  // edit, migration 0020). Everything else — seed pros/cons, photo,
  // country — stays from the static roster, and DB-only leaders are
  // appended as before. Without an edit the DB role/name equal the
  // static ones (seeded from the same file), so this is a no-op for
  // unedited leaders.
  const allLeaders = useMemo<Leader[]>(() => {
    const dbBySlug = new Map(dbLeaders.map((l) => [l.slug, l]));
    const staticSlugs = new Set(LEADERS.map((l) => l.slug));
    const merged = LEADERS.map((l) => {
      const db = dbBySlug.get(l.slug);
      return db ? { ...l, roleEn: db.roleEn, roleZh: db.roleZh, nameZh: db.nameZh } : l;
    });
    return [...merged, ...dbLeaders.filter((l) => !staticSlugs.has(l.slug))];
  }, [dbLeaders]);

  useEffect(() => {
    if (dbLeadersFetchStarted.current) return;
    dbLeadersFetchStarted.current = true;
    void loadDbLeaders();
  }, [loadDbLeaders]);

  const loadLeaderData = useCallback(async (slug: string) => {
    // D02: no backend — the wall is genuinely empty, not pending.
    if (!supabase) { setLeaderWallLoaded((m) => ({ ...m, [slug]: true })); return; }
    const inflight = leaderDataInflight.current.get(slug);
    if (inflight) return inflight;
    const p = (async () => {
      // D02: a retry clears the failed flag; it is set again only if
      // this attempt's wall query actually errors.
      setLeaderWallFailed((m) => ({ ...m, [slug]: false }));
      const deviceHash = getDeviceHash();
      const { data: leaderRow } = await supabase
        .from("leaders").select("id, photo_url, photo_license, photo_contributor, underlight_url").eq("slug", slug).maybeSingle();
      if (!leaderRow) {
        // Seed not run yet for this leader: wall stays empty, honestly.
        setLeaderDbReady((m) => ({ ...m, [slug]: false }));
        setLeaderWallLoaded((m) => ({ ...m, [slug]: true }));
        return;
      }
      leaderIds.current[slug] = leaderRow.id;
      setLeaderPhotos((m) => ({
        ...m,
        [slug]: {
          photoUrl: (leaderRow.photo_url as string | null) ?? null,
          photoLicense: (leaderRow.photo_license as string | null) ?? null,
          photoContributor: (leaderRow.photo_contributor as string | null) ?? null,
          underlightUrl: (leaderRow.underlight_url as string | null) ?? null,
        },
      }));
      setLeaderDbReady((m) => ({ ...m, [slug]: true }));
      const leaderId = leaderRow.id as string;

      // Wall query (Li, 2026-12-07): NO accounts() embed here. The anon
      // role has no SELECT grant on accounts, so embedding it 403s the
      // WHOLE query (42501) and the wall shows 0 posts to every logged-out
      // visitor — while the posts sit in the DB as published. Display
      // names are resolved below from the local session instead (own
      // posts show your name; other members show a stable generated
      // English name from their account id (Li, 2026-12-11: no "Member"
      // as an author name, same rule as no "Anonymous") — the embed
      // never resolved other users' names anyway, accounts RLS is
      // self-read only). Same for the rebuttals query below.
      const { data: reasons, error: reasonsError } = await supabase
        .from("reasons")
        .select("*")
        .eq("leader_id", leaderId)
        .eq("status", "published")
        .order("created_at", { ascending: false });
      // D02: a failed wall query is unknown, not zero — mark failed so
      // the page shows a retry instead of an empty wall.
      if (reasonsError) {
        setLeaderWallFailed((m) => ({ ...m, [slug]: true }));
        return;
      }
      // Hidden posts are excluded here, client-side — filtering in the
      // query would break on a DB that has not run migration 0006 yet.
      const list = (reasons || []).filter((r) => !(r as { hidden?: boolean }).hidden);
      const reasonIds = list.map((r) => r.id as string);

      let endorseMap: Record<string, { likes: number; dislikes: number; myVote: 0 | 1 | -1 }> = {};
      let rebuttalList: Rebuttal[] = [];
      let tagList: TagItem[] = [];
      if (reasonIds.length) {
        const { data: ends } = await supabase
          .from("endorsements")
          .select("reason_id, dir, account_id, device_hash")
          .in("reason_id", reasonIds);
        for (const e of ends || []) {
          const m = endorseMap[e.reason_id as string] ?? { likes: 0, dislikes: 0, myVote: 0 as 0 | 1 | -1 };
          if (e.dir === 1) m.likes += 1; else m.dislikes += 1;
          if ((user && e.account_id === user.id) || (!user && e.device_hash === deviceHash)) {
            m.myVote = e.dir as 1 | -1;
          }
          endorseMap[e.reason_id as string] = m;
        }
        const { data: rebs } = await supabase
          .from("rebuttals")
          .select("*")
          .in("reason_id", reasonIds)
          .order("created_at", { ascending: true });
        rebuttalList = (rebs || []).map((r) => ({
          id: r.id as string,
          reasonId: r.reason_id as string,
          kind: r.kind as "support" | "rebuttal",
          text: r.text as string,
          author: r.account_id
            ? (user && r.account_id === user.id ? user.name : fallbackDisplayName(r.account_id as string, nameLangForText(r.text as string)))
            : (() => {
                const stored = (r as { display_name?: string | null }).display_name;
                if (stored && nameFitsText(stored, r.text as string)) return stored;
                return fallbackDisplayName(r.id as string, nameLangForText(r.text as string));
              })(),
          anonymous: !r.account_id,
          createdAt: new Date(r.created_at as string).getTime(),
        }));
      }
      const { data: tagRows } = await supabase
        .from("tags")
        .select("*")
        .eq("leader_id", leaderId)
        .order("created_at", { ascending: false });
      if (tagRows?.length) {
        const tagIds = tagRows.map((tg) => tg.id as string);
        const { data: tvotes } = await supabase
          .from("tag_votes")
          .select("tag_id, account_id, device_hash")
          .in("tag_id", tagIds);
        const counts: Record<string, { votes: number; mine: boolean }> = {};
        for (const v of tvotes || []) {
          const c = counts[v.tag_id as string] ?? { votes: 0, mine: false };
          c.votes += 1;
          if ((user && v.account_id === user.id) || (!user && v.device_hash === deviceHash)) c.mine = true;
          counts[v.tag_id as string] = c;
        }
        // Top 3 by votes earn the gold badge (and a tag needs 3 votes to light up).
        tagList = [...tagRows]
          .sort((a, b) => (counts[b.id as string]?.votes || 0) - (counts[a.id as string]?.votes || 0))
          .map((tg, i) => {
            const c = counts[tg.id as string] ?? { votes: 0, mine: false };
            const label =
              (tg.labels as Record<string, string>)?.[lang] ||
              (tg.original_label as string);
            return {
              id: tg.id as string,
              leaderSlug: slug,
              label,
              originalLabel: tg.original_label as string,
              lang: tg.original_lang as string,
              votes: c.votes,
              votedByMe: c.mine,
              gold: i < 3 && c.votes >= 3,
            };
          });
      }

      const mapped: Post[] = list.map((r) => {
        const m = endorseMap[r.id as string] ?? { likes: 0, dislikes: 0, myVote: 0 as 0 | 1 | -1 };
        // Author name (Li, 2026-12-11): never "Anonymous". The stored
        // display_name (typed in the composer or auto-generated at post
        // time, migration 0025) is shown to everyone; legacy rows
        // without one get a stable generated name from the post id.
        const anonAuthor = (() => {
          const stored = (r as { display_name?: string | null }).display_name;
          // Stored name must fit the post's language script — a Chinese
          // post signed with an English name looks fake (Li, 2026-12-11);
          // substitute a generated fitting name for display.
          if (stored && nameFitsText(stored, r.text as string)) return stored;
          if (stored) return fallbackDisplayName(r.id as string, nameLangForText(r.text as string));
          if (!r.account_id && r.device_hash === deviceHash) {
            const mine = getDisplayName();
            if (mine && nameFitsText(mine, r.text as string)) return mine;
          }
          return fallbackDisplayName(r.id as string, (r.original_lang as string) || lang);
        })();
        return {
          id: r.id as string,
          leaderSlug: slug,
          stance: r.stance as "positive" | "negative",
          text: r.text as string,
          author: r.account_id
            ? (user && r.account_id === user.id ? user.name : fallbackDisplayName(r.account_id as string, (r.original_lang as string) || "en"))
            : anonAuthor,
          anonymous: !r.account_id,
          likes: m.likes,
          dislikes: m.dislikes,
          myVote: m.myVote,
          createdAt: new Date(r.created_at as string).getTime(),
          sourceUrl: (r.source_url as string) || undefined,
          sourceRequested: !!(r as { source_requested?: boolean }).source_requested,
          dims: Array.isArray((r as { dimensions?: unknown }).dimensions) && ((r as { dimensions: string[] }).dimensions.length > 0)
            ? (r as { dimensions: string[] }).dimensions.filter((d): d is string => typeof d === "string")
            : undefined,
          rebuttingId: (r.rebutting_id as string) || undefined,
          collapsed: !!(r as { collapsed?: boolean }).collapsed,
          collapseLabel: ((r as { collapse_label?: string | null }).collapse_label ?? null) as CollapseLabel | null,
          hidden: !!(r as { hidden?: boolean }).hidden,
          editedAt: (r as { edited_at?: string | null }).edited_at ? new Date((r as { edited_at: string }).edited_at).getTime() : undefined,
          isMine: (user && (r as { account_id?: string | null }).account_id === user.id) ||
            (!user && !(r as { account_id?: string | null }).account_id && (r as { device_hash?: string | null }).device_hash === deviceHash),
          rebuttingDeleted: !!(r as { rebutting_deleted?: boolean }).rebutting_deleted,
        };
      });
    setPosts((prev) => [...prev.filter((p) => p.leaderSlug !== slug), ...mapped]);
    setRebuttals((prev) => [...prev.filter((r) => !reasonIds.includes(r.reasonId)), ...rebuttalList]);
    setTags((prev) => [...prev.filter((tg) => tg.leaderSlug !== slug), ...tagList]);
    // D02: the wall is only "loaded" once reasons + endorsements +
    // rebuttals + tags are all in state — before this the detail page
    // must show "loading", never a 0-post wall.
    setLeaderWallLoaded((m) => ({ ...m, [slug]: true }));
    })();
    leaderDataInflight.current.set(slug, p);
    try { await p; } finally { leaderDataInflight.current.delete(slug); }
  }, [lang, user]);

  const loadMyPosts = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("reasons")
      .select("*, leaders(slug)")
      .eq("account_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    // Hidden posts are excluded, same as the walls.
    const rows = (data || []).filter((r) => !(r as { hidden?: boolean }).hidden);
    const ids = rows.map((r) => r.id as string);
    const counts: Record<string, { likes: number; dislikes: number }> = {};
    if (ids.length) {
      const { data: ends } = await supabase
        .from("endorsements").select("reason_id, dir").in("reason_id", ids);
      for (const e of ends || []) {
        const c = counts[e.reason_id as string] ?? { likes: 0, dislikes: 0 };
        if (e.dir === 1) c.likes += 1; else c.dislikes += 1;
        counts[e.reason_id as string] = c;
      }
    }
    setMyPosts(rows.map((r) => {
      const c = counts[r.id as string] ?? { likes: 0, dislikes: 0 };
      return {
        id: r.id as string,
        leaderSlug: ((r.leaders as { slug?: string } | null)?.slug) || "",
        stance: r.stance as "positive" | "negative",
        text: r.text as string,
        author: user.name,
        anonymous: false,
        likes: c.likes,
        dislikes: c.dislikes,
        myVote: 0 as const,
        createdAt: new Date(r.created_at as string).getTime(),
        sourceUrl: (r.source_url as string) || undefined,
        dims: Array.isArray((r as { dimensions?: unknown }).dimensions) && ((r as { dimensions: string[] }).dimensions.length > 0)
          ? (r as { dimensions: string[] }).dimensions.filter((d): d is string => typeof d === "string")
          : undefined,
        collapsed: !!(r as { collapsed?: boolean }).collapsed,
        collapseLabel: ((r as { collapse_label?: string | null }).collapse_label ?? null) as CollapseLabel | null,
        editedAt: (r as { edited_at?: string | null }).edited_at ? new Date((r as { edited_at: string }).edited_at).getTime() : undefined,
        isMine: true,
        rebuttingDeleted: !!(r as { rebutting_deleted?: boolean }).rebutting_deleted,
      };
    }));
  }, [user]);

  useEffect(() => { if (user) { void loadMyPosts(); void refreshProfile(); } }, [user, loadMyPosts, refreshProfile]);

  // --- posting --------------------------------------------------------------
  const submitPost = useCallback(async (
    leader: Leader, stance: "positive" | "negative", text: string,
    sourceUrl?: string, adToken?: string | null,
    opts?: { displayName?: string; sourceType?: string; dims?: string[]; rebuttingId?: string },
  ): Promise<SubmitResult> => {
    const trimmed = text.trim();
    const limit = charLimit();
    if (trimmed.length < 10) return { ok: false, error: "Please write at least 10 characters." };
    if (trimmed.length > limit) {
      return { ok: false, error: `Posts are limited to ${limit} characters for your account.` };
    }
    // Collapse screen (layer 1, client keyword screen): only a direct
    // violent threat is refused. Anything else problematic publishes
    // collapsed + labeled (collapseLabel), never deleted.
    const hasSource = !!sourceUrl?.trim();
    const screen = collapseFor(trimmed, hasSource);
    if (screen.level === "block") return { ok: false, error: screen.message };
    let collapseLabel: CollapseLabel | null = screen.collapseLabel ?? null;
    if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
    if (!user && !adToken && !ADS_DISABLED) {
      return { ok: false, error: "Please watch the 15-second ad first." };
    }
    // AI moderation (layer 2): the `moderate` Edge Function screens per
    // the moderation rules (direct threat → block; other problematic
    // content → collapse label; subjective remarks pass). If it is not
    // deployed or has no API key it answers 503 and this returns
    // unavailable — the post goes through with the client screen's
    // verdict and community review handles it. A missing key never
    // blocks a post. When the AI returns a collapse label, it wins
    // over the client keyword screen.
    const ai = await moderateReason({
      text: trimmed, stance, sourceUrl: sourceUrl?.trim() || null, sourceType: opts?.sourceType,
      leaderSlug: leader.slug,
    });
    if (!ai.unavailable) {
      if (ai.decision === "block") {
        return { ok: false, error: ai.message || "This post was blocked by moderation." };
      }
      // NOTE (Li, 2026-12-08): the stance-mismatch check was removed
      // entirely — a post is never refused for arguing the opposite of
      // the picked stance; it simply posts under the picked stance.
      // A stale deployed function may still answer "needs_source" — that
      // meant "B-level without a source", which now publishes collapsed
      // as an unsubstantiated allegation instead of being refused.
      // B7 fix (Li, 2026-12-07): "unsubstantiated" means "no source", so
      // it cannot apply when a source link is attached — the source is
      // the way out of this collapse (the client screen already says
      // so). The AI overrode a sourced Reuters edit with
      // "unsubstantiated" and the post stayed collapsed after reload.
      // The AI can still collapse for vulgar / personal_attack / graphic.
      if (ai.decision === "needs_source" || ai.collapse === "unsubstantiated") {
        if (!hasSource) collapseLabel = "unsubstantiated";
      } else if (ai.collapse) {
        collapseLabel = ai.collapse;
      }
    }
    // Hexagon auto-filing (Li, 2026-12-06): the user's manual dimension
    // picks win; when the user picked none, the AI's classification is
    // used. When the AI is unavailable the dimensions stay empty and
    // nothing breaks.
    const aiDims = (!ai.unavailable && ai.dimensions?.length)
      ? ai.dimensions.map((d) => AI_DIMENSION_LABELS[d]).filter((d): d is string => Boolean(d))
      : [];
    const finalDims = opts?.dims?.length ? opts.dims : aiDims;
    // Original language (Li, 2026-12-09): store the language the post
    // text is ACTUALLY written in, as detected by the AI moderation
    // screen — NOT the UI language. A user on the Chinese UI writing
    // in English used to get original_lang recorded as Chinese, so the
    // Chinese page never translated the post (same-lang short-circuit)
    // and the English page mistranslated it. Falls back to the UI
    // language when the AI is unavailable or did not detect one.
    const originalLang = (!ai.unavailable && ai.detected_lang) ? ai.detected_lang : lang;
    // Author name (Li, 2026-12-11): an anonymous post always carries a
    // name — the one typed in the composer, else this device's saved
    // name, else a fresh generated one matched to the post's language.
    // It is stored server-side (migration 0025) and shown to everyone;
    // "Anonymous" never appears as an author.
    const effectiveDisplayName = user
      ? null
      : (opts?.displayName?.trim() || getDisplayName() || randomDisplayName(originalLang));
    const res = await postReason({
      leaderSlug: leader.slug,
      stance,
      text: trimmed,
      originalLang,
      sourceUrl: sourceUrl?.trim() || null,
      adToken: user ? null : adToken,
      deviceHash: getDeviceHash(),
      rebuttingId: opts?.rebuttingId ?? null,
      collapseLabel,
      dimensions: finalDims,
      displayName: effectiveDisplayName,
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data?.error) {
      // 3-strike ban (Li, 2026-12-06): post_reason refuses a banned
      // device / revoked account with a machine code — surface it as a
      // readable refusal in the composer's existing error display.
      const e = res.data.error as string;
      if (e === "device_banned") {
        return { ok: false, error: "This device has been banned for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner." };
      }
      if (e === "account_revoked") {
        return { ok: false, error: "This account has been suspended for repeated violations (3 strikes). If you believe this is a mistake, contact the site owner." };
      }
      return { ok: false, error: e };
    }
    const id = res.data?.id as string | undefined;
    if (id) {
      // Remember this device's author name so its posts keep one
      // identity (a name typed in the composer overrides the saved one).
      if (!user && effectiveDisplayName) setDisplayName(effectiveDisplayName);
      const post: Post = {
        id, leaderSlug: leader.slug, stance, text: trimmed,
        author: user ? user.name : (effectiveDisplayName || randomDisplayName(originalLang)),
        anonymous: !user, likes: 0, dislikes: 0, myVote: 0,
        createdAt: Date.now(),
        sourceUrl: sourceUrl?.trim() || undefined,
        sourceType: opts?.sourceType || undefined,
        dims: finalDims.length ? finalDims : undefined,
        rebuttingId: opts?.rebuttingId || undefined,
        collapsed: collapseLabel !== null,
        collapseLabel,
      };
      setPosts((prev) => [post, ...prev]);
      if (user) void loadMyPosts();
    }
    return { ok: true };
  }, [charLimit, lang, supabase, user, loadMyPosts]);

  // --- edit / delete your own posts (Li, 2026-12-06) ----------------------
  // Edit changes only the reason text + the source link. The stance is
  // the vote and cannot change (delete and repost to change it). An edit
  // re-runs the collapse check (collapseFor, same as posting): a serious
  // allegation without a source becomes collapsed + labeled; adding a
  // source uncollapses it. A direct violent threat is refused here,
  // before the RPC is called. The RPC also checks ownership server-side.
  const editPost = useCallback(async (
    reasonId: string, stance: "positive" | "negative", text: string, sourceUrl?: string, sourceType?: string,
    leaderSlug?: string,
  ): Promise<SubmitResult> => {
    const trimmed = text.trim();
    const limit = charLimit();
    if (trimmed.length < 10) return { ok: false, error: "Please write at least 10 characters." };
    if (trimmed.length > limit) {
      return { ok: false, error: `Posts are limited to ${limit} characters for your account.` };
    }
    const screen = collapseFor(trimmed, !!sourceUrl?.trim());
    if (screen.level === "block") return { ok: false, error: screen.message };
    let collapseLabel: CollapseLabel | null = screen.collapseLabel ?? null;
    if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
    // AI moderation (layer 2, same as posting): direct threat -> block;
    // a collapse label from the AI wins over the client keyword screen.
    // Unavailable (not deployed / no key) -> the client screen governs.
    // NOTE (Li, 2026-12-08): no stance-mismatch refusal on edit either —
    // the check was removed entirely.
    const ai = await moderateReason({
      text: trimmed, stance, sourceUrl: sourceUrl?.trim() || null, sourceType: sourceType || null,
      leaderSlug: leaderSlug ?? null,
    });
    if (!ai.unavailable) {
      if (ai.decision === "block") {
        return { ok: false, error: ai.message || "This edit was blocked by moderation." };
      }
      // B7 fix (Li, 2026-12-07): same as posting — "unsubstantiated"
      // means "no source", so it cannot apply when the edit attaches a
      // source link. The AI overrode a sourced Reuters edit with
      // "unsubstantiated" and the post stayed collapsed after reload.
      // The AI can still collapse for vulgar / personal_attack / graphic.
      if (ai.decision === "needs_source" || ai.collapse === "unsubstantiated") {
        if (!sourceUrl?.trim()) collapseLabel = "unsubstantiated";
      } else if (ai.collapse) {
        collapseLabel = ai.collapse;
      }
    }
    // Hexagon auto-filing (Li, 2026-12-06): the edit form has no
    // dimension picker, so the AI's fresh classification always applies
    // here. When the AI is unavailable (dimsForEdit undefined) the
    // stored dimensions are untouched.
    const aiDims = (!ai.unavailable && ai.dimensions?.length)
      ? ai.dimensions.map((d) => AI_DIMENSION_LABELS[d]).filter((d): d is string => Boolean(d))
      : [];
    const dimsForEdit = !ai.unavailable ? aiDims : undefined;
    const res = await rpcEditReason({
      reasonId,
      text: trimmed,
      sourceUrl: sourceUrl?.trim() || null,
      sourceType: sourceType || null,
      collapseLabel,
      deviceHash: getDeviceHash(),
      dimensions: dimsForEdit ?? null,
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data?.error) return { ok: false, error: res.data.error };
    const editedAt = res.data?.edited_at ? new Date(res.data.edited_at as string).getTime() : Date.now();
    const collapsed = res.data?.collapsed ?? (collapseLabel !== null);
    const finalCollapseLabel = ((res.data?.collapse_label ?? collapseLabel ?? null) as CollapseLabel | null);
    const patch = (p: Post): Post => p.id === reasonId
      ? { ...p, text: trimmed, sourceUrl: sourceUrl?.trim() || undefined, sourceType: sourceType || undefined, collapsed, collapseLabel: finalCollapseLabel, editedAt, ...(dimsForEdit !== undefined ? { dims: dimsForEdit.length ? dimsForEdit : undefined } : {}) }
      : p;
    setPosts((prev) => prev.map(patch));
    setMyPosts((prev) => prev.map(patch));
    return { ok: true };
  }, [charLimit, supabase]);

  // Delete removes the row. The vote disappears with it (votes are
  // derived from posts), endorsements/reports/rebuttal follow-ups go
  // away via FK cascade, and a rebuttal post quoting this one survives
  // with its quote header showing "Original post deleted"
  // (rebutting_deleted set by the RPC). After deleting, the user can
  // post again on that leader. Points already awarded are NOT clawed back.
  const deletePost = useCallback(async (reasonId: string): Promise<SubmitResult> => {
    if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
    const res = await rpcDeleteReason(reasonId, getDeviceHash());
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data?.error) return { ok: false, error: res.data.error };
    setPosts((prev) => prev
      .filter((p) => p.id !== reasonId)
      .map((p) => p.rebuttingId === reasonId ? { ...p, rebuttingId: undefined, rebuttingDeleted: true } : p));
    setMyPosts((prev) => prev
      .filter((p) => p.id !== reasonId)
      .map((p) => p.rebuttingId === reasonId ? { ...p, rebuttingId: undefined, rebuttingDeleted: true } : p));
    setRebuttals((prev) => prev.filter((r) => r.reasonId !== reasonId));
    return { ok: true };
  }, [supabase]);

  // --- votes / follow-ups / reports / tags ---------------------------------
  const vote = useCallback(async (postId: string, dir: 1 | -1): Promise<string | null> => {
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await toggleEndorsement(postId, dir, getDeviceHash());
    if (!res.ok) return res.error;
    const counts = res.data;
    setPosts((prev) => prev.map((p) => {
      if (p.id !== postId) return p;
      const nextVote = p.myVote === dir ? 0 : dir;
      return { ...p, likes: counts.likes, dislikes: counts.dislikes, myVote: nextVote as 0 | 1 | -1 };
    }));
    setMyPosts((prev) => prev.map((p) => {
      if (p.id !== postId) return p;
      return { ...p, likes: counts.likes, dislikes: counts.dislikes };
    }));
    return null;
  }, []);

  const addRebuttalTo = useCallback(async (reasonId: string, kind: "support" | "rebuttal", text: string): Promise<string | null> => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return "Please write a follow-up of at least 3 characters.";
    if (trimmed.length > 500) return "Follow-ups are limited to 500 characters.";
    // Follow-ups are not collapsed (no collapse column on rebuttals);
    // only a direct violent threat is refused here.
    const screen = collapseFor(trimmed, false);
    if (screen.level === "block") return screen.message || "Blocked.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    // Same author-name rule as posts (Li, 2026-12-11): never "Anonymous".
    const effectiveDisplayName = user
      ? null
      : (getDisplayName() || randomDisplayName(lang));
    const res = await rpcAddRebuttal(reasonId, kind, trimmed, getDeviceHash(), effectiveDisplayName);
    if (!res.ok) return res.error;
    if (res.data?.error) return res.data.error;
    if (res.data?.id) {
      if (!user && effectiveDisplayName) setDisplayName(effectiveDisplayName);
      setRebuttals((prev) => [...prev, {
        id: res.data.id as string, reasonId, kind, text: trimmed,
        author: user ? user.name : (effectiveDisplayName || randomDisplayName(lang)),
        anonymous: !user, createdAt: Date.now(),
      }]);
    }
    return null;
  }, [user, lang]);

  const reportPost = useCallback(async (reasonId: string, reason: string): Promise<string | null> => {
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcReportReason(reasonId, reason, getDeviceHash());
    if (!res.ok) return res.error;
    // NOTE (Li, 2026-12-08): the "Wrong Stance" flag was removed along
    // with the stance-mismatch check — reports are now just logged for
    // owner review; no automatic re-review or hiding happens here.
    // One report per device per reason (report_reason dedupes).
    return null;
  }, []);

  const addTagTo = useCallback(async (leaderSlug: string, label: string): Promise<string | null> => {
    const trimmed = label.trim();
    if (trimmed.length < 2 || trimmed.length > 40) return "Tags are 2–40 characters.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcAddTag(leaderSlug, trimmed, lang, getDeviceHash());
    if (!res.ok) return res.error;
    if (res.data?.error) return res.data.error;
    await loadLeaderData(leaderSlug);
    return null;
  }, [lang, loadLeaderData]);

  const voteTagById = useCallback(async (tagId: string): Promise<string | null> => {
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcVoteTag(tagId, getDeviceHash());
    if (!res.ok) return res.error;
    const votes = res.data?.votes ?? 0;
    setTags((prev) => prev.map((tg) => tg.id === tagId
      ? { ...tg, votes, votedByMe: !tg.votedByMe, gold: tg.gold || votes >= 3 }
      : tg));
    return null;
  }, []);

  // --- nominations / portraits / points ------------------------------------
  const submitNominationTo = useCallback(async (name: string, wikiUrl?: string, wikidataId?: string): Promise<{ error: string | null; id?: string }> => {
    if (!user) return { error: "Please log in to nominate a figure." };
    if (!supabase) return { error: BACKEND_NOT_CONFIGURED };
    const res = await rpcSubmitNomination({
      name: name.trim(), wikiUrl: wikiUrl?.trim() || null,
      wikidataId: wikidataId?.trim() || null, deviceHash: getDeviceHash(),
    });
    if (!res.ok) return { error: res.error };
    if (res.data?.error) return { error: res.data.error };
    // Return the new nomination id so the submit page can ask the
    // auto-review function to check it (Li, 2026-12-07).
    return { error: null, id: res.data?.id };
  }, [user]);

  const suggestPortraitTo = useCallback(async (leaderSlug: string, photoFile: string, license: string): Promise<{ error: string | null; id?: string }> => {
    if (!user) return { error: "Please log in to suggest a portrait." };
    if (!supabase) return { error: BACKEND_NOT_CONFIGURED };
    const res = await rpcSuggestPortrait({
      leaderSlug, photoFile: photoFile.trim(), license, deviceHash: getDeviceHash(),
    });
    if (!res.ok) return { error: res.error };
    if (res.data?.error) return { error: res.data.error };
    // Return the new suggestion id so the upload page can ask the
    // review-portrait function to auto-approve it (Li, 2026-12-07).
    return { error: null, id: res.data?.id };
  }, [user]);

  const redeemProPoints = useCallback(async () => {
    if (!user) return { ok: false, error: "Please log in first." };
    if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
    if (user.points < 100) {
      return { ok: false, error: `You need ${100 - user.points} more points (100 points = 30 days Pro).` };
    }
    const res = await rpcRedeemPro();
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data?.error) return { ok: false, error: res.data.error };
    await refreshProfile();
    return { ok: true, proUntil: res.data?.pro_until };
  }, [user, refreshProfile]);

  const translatePostText = useCallback(async (postId: string) => {
    // Translate cache fix (Li, 2026-12-07): the cache key MUST include the
    // target language. Keyed by postId alone, a translation fetched in one
    // UI language was reused after switching languages (e.g. EN text cached
    // from an EN→EN click came back for a zh-CN request, so no Chinese ever
    // appeared). The DB cache in translateReason is already per-lang; the
    // client cache was not.
    const key = `${postId}:${lang}`;
    if (translations[key]) return { text: translations[key] };
    if (!supabase) return { error: BACKEND_NOT_CONFIGURED };
    const res = await translateReason(postId, lang);
    if (!res.ok) return { error: res.error };
    const text = res.data?.text;
    if (!text) return { error: "No translation is available for this post yet." };
    setTranslations((m) => ({ ...m, [key]: text }));
    return { text };
  }, [lang, supabase, translations]);

  // --- ad watch (server-side 15s check) ------------------------------------
  const startAdWatch = useCallback(async (leaderSlug: string): Promise<string | null> => {
    if (!supabase) return null; // preview only; submit will refuse honestly
    const res = await rpcStartAdWatch(getDeviceHash(), leaderSlug);
    if (!res.ok) return null;
    return (res.data as unknown as string) || null;
  }, []);

  const finishAdWatch = useCallback(async (watchId: string): Promise<string | null> => {
    if (!supabase || !watchId) return null;
    const res = await rpcIssueAdToken(watchId, getDeviceHash());
    if (!res.ok) return null;
    return (res.data as unknown as string) || null;
  }, []);

  const value: Ctx = {
    lang, setLang, dict, t,
    backendConfigured: isBackendConfigured,
    authReady, user,
    register, login, logout,
    posts, myPosts, rebuttals, tags, pointsEvents,
    loadLeaderData, leaderDbReady, leaderPhotos,
    boardCounts, loadBoardCounts, boardCountsLoaded, boardCountsFailed, boardCountsUpdatedAt,
    loadLeaderPhotos, refreshLeaderPhoto,
    allLeaders, loadDbLeaders, dbLeadersLoaded, leaderWallLoaded, leaderWallFailed,
    submitPost, vote, addRebuttalTo, reportPost,
    editPost, deletePost,
    addTagTo, voteTagById,
    submitNominationTo, suggestPortraitTo,
    redeemProPoints, translatePostText, translations,
    startAdWatch, finishAdWatch,
    charLimit, isPro, refreshProfile,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

// Leader display name in the current UI language.
// zh-TW shows Traditional Chinese (converted from the Simplified stored
// form via toTraditional); zh-CN shows Simplified as stored.
export function leaderName(l: Leader, lang: LangCode): string {
  // Taiwan uses different transliterations for foreign names (Li,
  // 2026-12-08: Trump is 川普 in Taiwan, 特朗普 on the mainland) —
  // a Traditional-character conversion of the mainland name is not
  // enough. TW_NAMES holds the Taiwan rendering where it differs.
  if (lang === "zh-TW") return TW_NAMES[l.slug] ?? toTraditional(l.nameZh);
  if (lang === "zh-CN") return l.nameZh;
  return l.nameEn;
}
export function countryName(l: Leader, lang: LangCode): string {
  if (lang === "zh-TW") return toTraditional(l.countryZh);
  if (lang === "zh-CN") return l.countryZh;
  return l.countryEn;
}
export function roleName(l: Leader, lang: LangCode): string {
  if (lang === "zh-TW") return toTraditional(l.roleZh);
  if (lang === "zh-CN") return l.roleZh;
  return l.roleEn;
}
// Detail-page title line (Muse v74): short office label, e.g. "Head of
// state" — never the full role string. No country suffix (Li,
// 2026-12-09): the national flag sits right next to the title, so the
// country name is redundant.
// Sparse figure with no English role yet (Li, 2026-12-07 — Yao
// Huaming): show the original-language role instead of the broken
// " · Country" that displayTitleEn builds from an empty role; the
// detail page's translate button translates it from there.
export function titleName(l: Leader, lang: LangCode): string {
  if (!l.roleEn && l.roleZh) return l.roleZh;
  if (lang === "zh-TW") return toTraditional(displayTitleZh(l));
  if (lang === "zh-CN") return displayTitleZh(l);
  return displayTitleEn(l);
}
