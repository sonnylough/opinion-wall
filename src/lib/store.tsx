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
import { LangCode, getDict, Dict } from "./i18n";
import { Leader, displayTitleEn, displayTitleZh } from "@/data/leaders";
import { toTraditional } from "@/lib/zh-tw";
import {
  supabase, isBackendConfigured, BACKEND_NOT_CONFIGURED,
  startAdWatch as rpcStartAdWatch, issueAdToken as rpcIssueAdToken,
  checkRegistrationLimit, logRegistration, postReason, toggleEndorsement,
  addRebuttal as rpcAddRebuttal, reportReason as rpcReportReason,
  addTag as rpcAddTag, voteTag as rpcVoteTag, submitNomination as rpcSubmitNomination,
  suggestPortrait as rpcSuggestPortrait, redeemPro as rpcRedeemPro,
  translateReason,
} from "./supabase";
import { getDeviceHash, deviceTail, loadLang, saveLang, getDisplayName, setDisplayName } from "./device";
import { screenText, isDisposableEmail } from "./moderation";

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
};

export type SubmitResult = { ok: boolean; error?: string; needsSource?: boolean };

type Ctx = {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  dict: Dict;
  t: (k: keyof Dict) => string;
  backendConfigured: boolean;
  authReady: boolean;
  user: Account | null;
  register: (name: string, email: string, password: string, captchaToken?: string) => Promise<{ error: string | null; needsEmailConfirmation?: boolean }>;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => void;
  posts: Post[];
  myPosts: Post[];
  rebuttals: Rebuttal[];
  tags: TagItem[];
  pointsEvents: PointsEvent[];
  loadLeaderData: (slug: string) => Promise<void>;
  leaderDbReady: Record<string, boolean>;
  /** Live vote units per leader slug (homepage board). Empty = no votes. */
  boardCounts: Record<string, BoardCount>;
  loadBoardCounts: () => Promise<void>;
  submitPost: (leader: Leader, stance: "positive" | "negative", text: string, sourceUrl?: string, adToken?: string | null, opts?: { displayName?: string; sourceType?: string; dims?: string[]; rebuttingId?: string }) => Promise<SubmitResult>;
  vote: (postId: string, dir: 1 | -1) => Promise<string | null>;
  addRebuttalTo: (reasonId: string, kind: "support" | "rebuttal", text: string) => Promise<string | null>;
  reportPost: (reasonId: string, reason: string) => Promise<string | null>;
  addTagTo: (leaderSlug: string, label: string) => Promise<string | null>;
  voteTagById: (tagId: string) => Promise<string | null>;
  submitNominationTo: (name: string, wikiUrl?: string, wikidataId?: string) => Promise<string | null>;
  suggestPortraitTo: (leaderSlug: string, photoFile: string, license: string) => Promise<string | null>;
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
  const [boardCounts, setBoardCounts] = useState<Record<string, BoardCount>>({});
  const boardCountsInflight = useRef<Promise<void> | null>(null);
  const leaderIds = useRef<Record<string, string>>({});
  const loadedLeaders = useRef<Set<string>>(new Set());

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
      document.documentElement.dir = ["ar", "fa", "he"].includes(l) ? "rtl" : "ltr";
    } catch { /* noop */ }
  }, []);

  const dict = useMemo(() => getDict(lang), [lang]);
  const t = useCallback((k: keyof Dict) => dict[k], [dict]);

  // --- profile ------------------------------------------------------------
  const loadProfile = useCallback(async (userId: string, email: string, displayName: string) => {
    if (!supabase) return null;
    const { data } = await supabase.from("accounts").select("*").eq("id", userId).maybeSingle();
    if (data) {
      const acc: Account = {
        id: data.id, name: data.display_name, email: data.email,
        points: data.points ?? 0, nominations: data.nominations ?? 0,
        certified: !!data.certified, xp: data.xp ?? 0,
        createdAt: new Date(data.created_at).getTime(),
        proUntil: data.pro_until ?? null, supporterTier: data.supporter_tier ?? null,
      };
      setUser(acc);
      return acc;
    }
    // First login after signup: create the profile row (id = auth user id).
    const { data: inserted, error } = await supabase.from("accounts").upsert({
      id: userId, email, display_name: displayName || email.split("@")[0],
      points: 0, nominations: 0, certified: false, xp: 0,
    }).select("*").single();
    if (error || !inserted) return null;
    const acc: Account = {
      id: inserted.id, name: inserted.display_name, email: inserted.email,
      points: 0, nominations: 0, certified: false, xp: 0,
      createdAt: new Date(inserted.created_at).getTime(),
      proUntil: inserted.pro_until ?? null, supporterTier: inserted.supporter_tier ?? null,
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
    if (error) return { error: error.message };
    await logRegistration(deviceHash, em);
    if (data.session?.user) {
      await loadProfile(data.session.user.id, em, name.trim());
      return { error: null };
    }
    // Email confirmation is enabled in Supabase: no session until the
    // user clicks the confirmation link. Not an error — say so plainly.
    return { error: null, needsEmailConfirmation: true };
  }, [loadProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const em = email.trim().toLowerCase();
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const { data, error } = await supabase.auth.signInWithPassword({ email: em, password });
    if (error) return error.message;
    if (data.user) {
      await loadProfile(
        data.user.id,
        data.user.email || em,
        (data.user.user_metadata?.display_name as string) || "",
      );
    }
    return null;
  }, [loadProfile]);

  const logout = useCallback(() => {
    if (supabase) void supabase.auth.signOut();
    setUser(null);
    setMyPosts([]);
    setPointsEvents([]);
  }, []);

  // --- board counts (homepage: live votes for all leaders) --------------
  // One bulk fetch of published reasons + endorsements, reduced to
  // vote units per leader slug (same definition as votesFromPosts).
  // Static seed pros/cons are never read here. With an empty DB (or no
  // backend) the map stays empty and every card shows Score 0 /
  // "No votes yet". Concurrent calls are deduped; each homepage mount
  // refetches so counts are fresh after posting elsewhere.
  const loadBoardCounts = useCallback(async () => {
    if (!supabase) return;
    if (boardCountsInflight.current) return boardCountsInflight.current;
    const p = (async () => {
      const { data: leaderRows } = await supabase.from("leaders").select("id, slug").limit(1000);
      const idToSlug = new Map((leaderRows || []).map((r) => [r.id as string, r.slug as string]));
      const { data: reasons } = await supabase
        .from("reasons")
        .select("id, leader_id, stance")
        .eq("status", "published")
        .limit(10000);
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
      const { data: ends } = await supabase
        .from("endorsements")
        .select("reason_id, dir")
        .limit(20000);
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
    })();
    boardCountsInflight.current = p;
    try { await p; } finally { boardCountsInflight.current = null; }
  }, []);

  // --- leader data (reasons / votes / follow-ups / tags) -------------------
  const loadLeaderData = useCallback(async (slug: string) => {
    if (!supabase || loadedLeaders.current.has(slug)) return;
    loadedLeaders.current.add(slug);
    const deviceHash = getDeviceHash();
    const { data: leaderRow } = await supabase
      .from("leaders").select("id").eq("slug", slug).maybeSingle();
    if (!leaderRow) {
      // Seed not run yet for this leader: wall stays empty, honestly.
      setLeaderDbReady((m) => ({ ...m, [slug]: false }));
      return;
    }
    leaderIds.current[slug] = leaderRow.id;
    setLeaderDbReady((m) => ({ ...m, [slug]: true }));
    const leaderId = leaderRow.id as string;

    const { data: reasons } = await supabase
      .from("reasons")
      .select("*, accounts(display_name)")
      .eq("leader_id", leaderId)
      .eq("status", "published")
      .order("created_at", { ascending: false });
    const list = reasons || [];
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
        .select("*, accounts(display_name)")
        .in("reason_id", reasonIds)
        .order("created_at", { ascending: true });
      rebuttalList = (rebs || []).map((r) => ({
        id: r.id as string,
        reasonId: r.reason_id as string,
        kind: r.kind as "support" | "rebuttal",
        text: r.text as string,
        author: r.account_id
          ? ((r.accounts as { display_name?: string } | null)?.display_name || "Member")
          : `Anonymous #${String(r.device_hash || "").replace(/[^a-zA-Z0-9]/g, "").slice(-4) || "0000"}`,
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
            lang: tg.original_lang as string,
            votes: c.votes,
            votedByMe: c.mine,
            gold: i < 3 && c.votes >= 3,
          };
        });
    }

    const mapped: Post[] = list.map((r) => {
      const m = endorseMap[r.id as string] ?? { likes: 0, dislikes: 0, myVote: 0 as 0 | 1 | -1 };
      // Anonymous author label: a display name typed in the composer is
      // shown on this device's own posts only (device-local, see
      // lib/device.ts); everyone else sees "Anonymous #tail".
      const anonAuthor = (() => {
        const tail = String(r.device_hash || "").replace(/[^a-zA-Z0-9]/g, "").slice(-4) || "0000";
        if (!r.account_id && r.device_hash === deviceHash) {
          const mine = getDisplayName();
          if (mine) return mine;
        }
        return `Anonymous #${tail}`;
      })();
      return {
        id: r.id as string,
        leaderSlug: slug,
        stance: r.stance as "positive" | "negative",
        text: r.text as string,
        author: r.account_id
          ? ((r.accounts as { display_name?: string } | null)?.display_name || "Member")
          : anonAuthor,
        anonymous: !r.account_id,
        likes: m.likes,
        dislikes: m.dislikes,
        myVote: m.myVote,
        createdAt: new Date(r.created_at as string).getTime(),
        sourceUrl: (r.source_url as string) || undefined,
        sourceRequested: !!(r as { source_requested?: boolean }).source_requested,
        rebuttingId: (r.rebutting_id as string) || undefined,
      };
    });
    setPosts((prev) => [...prev.filter((p) => p.leaderSlug !== slug), ...mapped]);
    setRebuttals((prev) => [...prev.filter((r) => !reasonIds.includes(r.reasonId)), ...rebuttalList]);
    setTags((prev) => [...prev.filter((tg) => tg.leaderSlug !== slug), ...tagList]);
  }, [lang, user]);

  const loadMyPosts = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("reasons")
      .select("*, leaders(slug)")
      .eq("account_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    const rows = data || [];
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
    const screen = screenText(trimmed);
    if (screen.level === "A") return { ok: false, error: screen.message };
    if (screen.level === "B" && !sourceUrl?.trim()) {
      return { ok: false, needsSource: true, error: screen.message };
    }
    if (!supabase) return { ok: false, error: BACKEND_NOT_CONFIGURED };
    if (!user && !adToken) {
      return { ok: false, error: "Please watch the 15-second ad first." };
    }
    const res = await postReason({
      leaderSlug: leader.slug,
      stance,
      text: trimmed,
      originalLang: lang,
      sourceUrl: sourceUrl?.trim() || null,
      adToken: user ? null : adToken,
      deviceHash: getDeviceHash(),
      rebuttingId: opts?.rebuttingId ?? null,
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data?.error) return { ok: false, error: res.data.error };
    if (res.data?.needs_source) {
      return { ok: false, needsSource: true, error: "Please add a source link for this serious accusation, then resubmit. No violation is recorded." };
    }
    const id = res.data?.id as string | undefined;
    if (id) {
      // Anonymous display name is device-local (see lib/device.ts): save
      // it so this device's own posts keep showing it after a reload.
      if (!user && opts?.displayName?.trim()) setDisplayName(opts.displayName.trim());
      const post: Post = {
        id, leaderSlug: leader.slug, stance, text: trimmed,
        author: user ? user.name : (opts?.displayName?.trim() || `Anonymous #${deviceTail()}`),
        anonymous: !user, likes: 0, dislikes: 0, myVote: 0,
        createdAt: Date.now(),
        sourceUrl: sourceUrl?.trim() || undefined,
        sourceType: opts?.sourceType || undefined,
        dims: opts?.dims?.length ? opts.dims : undefined,
        rebuttingId: opts?.rebuttingId || undefined,
      };
      setPosts((prev) => [post, ...prev]);
      if (user) void loadMyPosts();
    }
    return { ok: true };
  }, [charLimit, lang, supabase, user, loadMyPosts]);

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
    const screen = screenText(trimmed);
    if (screen.level === "A") return screen.message || "Blocked.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcAddRebuttal(reasonId, kind, trimmed, getDeviceHash());
    if (!res.ok) return res.error;
    if (res.data?.error) return res.data.error;
    if (res.data?.id) {
      setRebuttals((prev) => [...prev, {
        id: res.data.id as string, reasonId, kind, text: trimmed,
        author: user ? user.name : `Anonymous #${deviceTail()}`,
        anonymous: !user, createdAt: Date.now(),
      }]);
    }
    return null;
  }, [user]);

  const reportPost = useCallback(async (reasonId: string, reason: string): Promise<string | null> => {
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcReportReason(reasonId, reason, getDeviceHash());
    if (!res.ok) return res.error;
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
  const submitNominationTo = useCallback(async (name: string, wikiUrl?: string, wikidataId?: string): Promise<string | null> => {
    if (!user) return "Please log in to nominate a figure.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcSubmitNomination({
      name: name.trim(), wikiUrl: wikiUrl?.trim() || null,
      wikidataId: wikidataId?.trim() || null, deviceHash: getDeviceHash(),
    });
    if (!res.ok) return res.error;
    if (res.data?.error) return res.data.error;
    return null;
  }, [user]);

  const suggestPortraitTo = useCallback(async (leaderSlug: string, photoFile: string, license: string): Promise<string | null> => {
    if (!user) return "Please log in to suggest a portrait.";
    if (!supabase) return BACKEND_NOT_CONFIGURED;
    const res = await rpcSuggestPortrait({
      leaderSlug, photoFile: photoFile.trim(), license, deviceHash: getDeviceHash(),
    });
    if (!res.ok) return res.error;
    if (res.data?.error) return res.data.error;
    return null;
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
    if (translations[postId]) return { text: translations[postId] };
    if (!supabase) return { error: BACKEND_NOT_CONFIGURED };
    const res = await translateReason(postId, lang);
    if (!res.ok) return { error: res.error };
    const text = res.data?.text;
    if (!text) return { error: "No translation is available for this post yet." };
    setTranslations((m) => ({ ...m, [postId]: text }));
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
    loadLeaderData, leaderDbReady,
    boardCounts, loadBoardCounts,
    submitPost, vote, addRebuttalTo, reportPost,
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
  if (lang === "zh-TW") return toTraditional(l.nameZh);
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
// Detail-page title line (Muse v74): short office label + country,
// e.g. "Head of state · United States" — never the full role string.
export function titleName(l: Leader, lang: LangCode): string {
  if (lang === "zh-TW") return toTraditional(displayTitleZh(l));
  if (lang === "zh-CN") return displayTitleZh(l);
  return displayTitleEn(l);
}
