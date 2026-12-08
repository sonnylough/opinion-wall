-- Opinion Wall — Supabase schema (production).
-- Create a Supabase project, run this whole file in the SQL editor,
-- set the env vars (see .env.example / README), and the site talks to
-- these tables through the anon key + RLS + the SECURITY DEFINER RPCs
-- below. Auth is Supabase Auth (email + password); accounts.id IS
-- auth.users.id. No password column exists anywhere.
-- Re-running the file is safe: every statement is idempotent.
--
-- Tables mirror the Muse fullstack build (migrations 0001-0020):
-- leaders, accounts, sessions, reasons, rebuttals, endorsements,
-- tags, tag_votes, reports, translations, contribution_events,
-- ad_watch_sessions, ad_tokens, registration_log, violations,
-- banned_devices, reason_tags, reason_dimensions.

create extension if not exists "pgcrypto";
create extension if not exists "citext"; -- accounts.email / registration_log.email use citext

create table if not exists leaders (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  wikidata_id text unique,
  name_en text not null,
  name_zh text,
  names jsonb not null default '{}'::jsonb, -- per-language names, fallback en
  country_code text not null,               -- ISO alpha-2, or ORG code
  country_en text not null,
  country_zh text,
  continent text not null,                  -- Asia|Europe|Africa|North America|South America|Oceania|Global|Regional
  role_en text not null,
  role_zh text,
  photo_url text,
  photo_license text,                       -- Public domain | CC0 | CC BY | CC BY-SA | AI-generated
  photo_contributor text,                   -- display name of the portrait contributor (AI portraits: shown on the leader page)
  underlight_url text,                      -- owner-uploaded bottom-lit "negative" portrait (migration 0015); NULL = CSS underlight instead
  org boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  email citext unique not null,
  display_name text not null,
  password_hash text not null,              -- argon2/bcrypt via Supabase Auth in production
  points int not null default 0,
  nominations int not null default 0,
  certified boolean not null default false,
  revoked boolean not null default false,   -- 3-strike ban (migration 0008): true = account suspended
  xp int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists reasons (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid references leaders(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  stance text not null check (stance in ('positive','negative')),
  text text not null,
  original_lang text not null default 'en',
  source_url text,
  source_state_media boolean not null default false,
  status text not null default 'published' check (status in ('published','pending','blocked')),
  created_at timestamptz not null default now(),
  -- Quote-Rebuttal (Li, 2026-12-06): the reason this post directly rebuts.
  -- NULL = an independent view; non-NULL = a cross-camp rebuttal that
  -- appears in the OPPOSITE wall from its target, counts as 1 vote on its
  -- own side, and uses the author's one-post-per-leader quota. A rebuttal
  -- must target a reason on the same leader with the opposite stance.
  rebutting_id uuid references reasons(id) on delete set null,
  -- Collapse + label (Li, 2026-12-06): problematic posts are published
  -- collapsed and labeled (like X sensitive content), not deleted. Only
  -- a direct violent threat is refused, client-side, before this insert.
  collapsed boolean not null default false,
  collapse_label text check (collapse_label is null or collapse_label in ('unsubstantiated','vulgar','personal_attack','graphic')),
  -- Trojan Horse (Li, 2026-12-06): hidden by the Wrong Stance re-review
  -- (3 'wrong_stance' reports + AI confirms a mismatch). The row is kept
  -- for owner review; wall lists exclude it client-side.
  hidden boolean not null default false,
  -- AI dimension auto-filing (Li, 2026-12-06): 0–2 of the six display
  -- labels (Economy, Diplomacy, Leadership, Public Trust, Social Policy,
  -- Communication). The user's manual pick wins; otherwise the AI
  -- moderate function files it. Empty when the AI is unavailable.
  dimensions text[] not null default '{}',
  unique (leader_id, account_id),
  unique (leader_id, device_hash)
);

-- Migration for existing databases (run once; safe to re-run):
alter table reasons add column if not exists rebutting_id uuid references reasons(id) on delete set null;
alter table reasons add column if not exists collapsed boolean not null default false;
alter table reasons add column if not exists collapse_label text check (collapse_label is null or collapse_label in ('unsubstantiated','vulgar','personal_attack','graphic'));
alter table reasons add column if not exists edited_at timestamptz;
alter table reasons add column if not exists rebutting_deleted boolean not null default false;
alter table reasons add column if not exists dimensions text[] not null default '{}';

create table if not exists rebuttals (
  id uuid primary key default gen_random_uuid(),
  reason_id uuid references reasons(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  kind text not null check (kind in ('support','rebuttal')),
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists endorsements (
  id uuid primary key default gen_random_uuid(),
  reason_id uuid references reasons(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  dir int not null check (dir in (1,-1)),
  created_at timestamptz not null default now(),
  unique (reason_id, account_id),
  unique (reason_id, device_hash)
);

create table if not exists tags (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid references leaders(id) on delete cascade,
  original_label text not null,
  original_lang text not null,
  labels jsonb not null default '{}'::jsonb, -- auto-translated into all UI languages
  created_by uuid references accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists tag_votes (
  id uuid primary key default gen_random_uuid(),
  tag_id uuid references tags(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  created_at timestamptz not null default now(),
  unique (tag_id, account_id),
  unique (tag_id, device_hash)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reason_id uuid references reasons(id) on delete cascade,
  rebuttal_id uuid references rebuttals(id) on delete cascade,
  device_hash text not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (reason_id, device_hash)
);

create table if not exists translations (
  id uuid primary key default gen_random_uuid(),
  target_type text not null, -- 'reason' | 'rebuttal' | 'role'
  target_id text not null, -- reason id (uuid text) | leader slug / QID for roles
  lang text not null,
  text text not null,
  created_at timestamptz not null default now(),
  unique (target_type, target_id, lang)
);

create table if not exists contribution_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  kind text not null, -- 'nomination' | 'portrait' | 'liked-reason'
  points int not null,
  created_at timestamptz not null default now()
);

create table if not exists ad_watch_sessions (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null,
  leader_id uuid references leaders(id) on delete cascade,
  started_at timestamptz not null default now()
);

create table if not exists ad_tokens (
  id uuid primary key default gen_random_uuid(),
  watch_id uuid references ad_watch_sessions(id) on delete cascade,
  device_hash text not null,
  used_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists registration_log (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null,
  email citext,
  created_at timestamptz not null default now()
);

create table if not exists violations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  kind text not null, -- 'A' | 'B'
  created_at timestamptz not null default now()
);

create table if not exists banned_devices (
  device_hash text primary key,
  reason text,
  created_at timestamptz not null default now()
);

-- Anti-brush: max 2 anonymous main posts per figure per device is enforced
-- by the unique (leader_id, device_hash) constraint on reasons, plus
-- the post_reason RPC (one post per leader per account/device).
-- Row Level Security and the RPCs are defined in MIGRATION 002 below.

-- Seed note: leaders are seeded from src/data/leaders.ts via
-- supabase/seed-leaders.mjs (upsert by slug), or refreshed from Wikidata
-- with supabase/seed-from-wikidata.mjs (SPARQL P35/P6, no deceased, start
-- date >= 2010-01-01, country validated by P27/P17).

-- ============================================================================
-- MIGRATION 002 — Supabase Auth + server-side RPCs (deployable build).
-- Run the whole file once in the Supabase SQL editor; every statement
-- below is idempotent (IF NOT EXISTS / OR REPLACE), so re-running is safe.
-- Auth is Supabase Auth (email + password): accounts.id IS auth.users.id.
-- There is no password column anywhere — passwords live only in Auth.
-- The old `sessions` table is unused (Auth manages sessions) and kept
-- only for history; nothing reads it.
-- ============================================================================

-- Accounts: drop the local password hash, add Pro / supporter fields.
alter table accounts drop column if exists password_hash;
alter table accounts add column if not exists pro_until timestamptz;
alter table accounts add column if not exists supporter_tier text
  check (supporter_tier is null or supporter_tier in ('supporter','pro'));
alter table accounts add column if not exists is_owner boolean not null default false;
alter table accounts add column if not exists revoked boolean not null default false;
-- is_owner: the site owner sets their own row to true once (SQL below).
-- Only the owner can approve nominations / portraits (see RPCs).
--   update accounts set is_owner = true where email = 'owner@example.com';

-- Ad tokens need the token value itself (single-use, 2-minute TTL).
alter table ad_tokens add column if not exists token text;

-- B-level moderation: a post waiting on its author to add a source.
alter table reasons add column if not exists source_requested boolean not null default false;

-- Points ledger: link an award back to the reason that earned it
-- (so the +15 for 10 likes is paid exactly once).
alter table contribution_events add column if not exists reason_id uuid references reasons(id) on delete set null;
alter table contribution_events add column if not exists note text;

-- Figure nominations (from /submit; name or Wikipedia link only).
create table if not exists figure_nominations (
  id uuid primary key default gen_random_uuid(),
  submitter uuid references accounts(id) on delete set null,
  name text not null,
  wiki_url text,
  wikidata_id text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text,
  created_at timestamptz not null default now()
);
create index if not exists figure_nominations_wikidata_idx on figure_nominations(wikidata_id);
create index if not exists figure_nominations_submitter_idx on figure_nominations(submitter, created_at);

-- Portrait suggestions (Wikimedia file name + license; owner approves).
create table if not exists portrait_suggestions (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid references leaders(id) on delete cascade,
  suggested_by uuid references accounts(id) on delete set null,
  photo_file text not null,
  license text not null check (license in ('Public domain','CC0','CC BY','CC BY-SA','AI-generated')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Row Level Security. Reads are public where the product shows them;
-- writes go through SECURITY DEFINER RPCs below (never direct inserts
-- from the anon key), so a tampered client cannot forge votes, points
-- or ad tokens.
-- ============================================================================
alter table leaders enable row level security;
alter table accounts enable row level security;
alter table reasons enable row level security;
alter table rebuttals enable row level security;
alter table endorsements enable row level security;
alter table tags enable row level security;
alter table tag_votes enable row level security;
alter table reports enable row level security;
alter table translations enable row level security;
alter table contribution_events enable row level security;
alter table ad_watch_sessions enable row level security;
alter table ad_tokens enable row level security;
alter table registration_log enable row level security;
alter table violations enable row level security;
alter table banned_devices enable row level security;
alter table figure_nominations enable row level security;
alter table portrait_suggestions enable row level security;

drop policy if exists "leaders public read" on leaders;
create policy "leaders public read" on leaders for select using (true);

drop policy if exists "accounts self read" on accounts;
create policy "accounts self read" on accounts for select using (auth.uid() = id);
drop policy if exists "accounts self insert" on accounts;
create policy "accounts self insert" on accounts for insert with check (auth.uid() = id);
drop policy if exists "accounts self update" on accounts;
create policy "accounts self update" on accounts for update using (auth.uid() = id);

drop policy if exists "reasons public read" on reasons;
create policy "reasons public read" on reasons for select using (status = 'published');
drop policy if exists "rebuttals public read" on rebuttals;
create policy "rebuttals public read" on rebuttals for select using (true);
drop policy if exists "endorsements public read" on endorsements;
create policy "endorsements public read" on endorsements for select using (true);
drop policy if exists "tags public read" on tags;
create policy "tags public read" on tags for select using (true);
drop policy if exists "tag_votes public read" on tag_votes;
create policy "tag_votes public read" on tag_votes for select using (true);
drop policy if exists "translations public read" on translations;
create policy "translations public read" on translations for select using (true);
drop policy if exists "contribution_events self read" on contribution_events;
create policy "contribution_events self read" on contribution_events
  for select using (auth.uid() = account_id);
drop policy if exists "figure_nominations self read" on figure_nominations;
create policy "figure_nominations self read" on figure_nominations
  for select using (auth.uid() = submitter);
drop policy if exists "portrait_suggestions self read" on portrait_suggestions;
create policy "portrait_suggestions self read" on portrait_suggestions
  for select using (auth.uid() = suggested_by);
-- No direct-insert/update policies on reasons, endorsements, rebuttals,
-- tags, tag_votes, reports, contribution_events, ad_* tables,
-- registration_log or nominations: all writes go through the RPCs below.
-- (No policy = denied for anon/authenticated direct writes.)

-- ============================================================================
-- Helpers
-- ============================================================================
create or replace function public.is_owner(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts where id = p_uid and is_owner = true);
$$;

create or replace function public.award_points(
  p_account_id uuid, p_kind text, p_points int, p_reason_id uuid default null, p_note text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into contribution_events (account_id, kind, points, reason_id, note)
  values (p_account_id, p_kind, p_points, p_reason_id, p_note);
  update accounts set points = points + p_points, xp = xp + greatest(p_points, 0)
  where id = p_account_id;
end;
$$;

-- ============================================================================
-- RPC: registration limit + logging (anti-brush: max 2 / device / 24h)
-- ============================================================================
create or replace function public.check_registration_limit(p_device_hash text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from registration_log
  where device_hash = p_device_hash and created_at >= now() - interval '24 hours';
$$;

create or replace function public.log_registration(p_device_hash text, p_email citext)
returns void language sql security definer set search_path = public as $$
  insert into registration_log (device_hash, email) values (p_device_hash, p_email);
$$;

-- ============================================================================
-- RPC: ad watch — server-side 15s enforcement
-- start_ad_watch(device_hash, leader_slug) -> watch_id (server now())
-- issue_ad_token(watch_id, device_hash) -> token | null
--   Only when now - started_at >= 15s. Token: 2-minute TTL, single-use.
-- ============================================================================
create or replace function public.start_ad_watch(p_device_hash text, p_leader_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_leader uuid; v_id uuid;
begin
  select id into v_leader from leaders where slug = p_leader_slug;
  insert into ad_watch_sessions (device_hash, leader_id) values (p_device_hash, v_leader)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.issue_ad_token(p_watch_id uuid, p_device_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare v_started timestamptz; v_token text;
begin
  select started_at into v_started from ad_watch_sessions
  where id = p_watch_id and device_hash = p_device_hash;
  if v_started is null then return null; end if;
  if now() - v_started < interval '15 seconds' then return null; end if;
  -- Token generation must not need pgcrypto: the live DB reports
  -- "function gen_random_bytes(integer) does not exist" (2026-12-07),
  -- so issue_ad_token errored on EVERY call and no anonymous post
  -- could ever get a token. gen_random_uuid() is a PG13+ built-in and
  -- always available; two UUIDs give 64 hex chars of entropy.
  v_token := 'ad_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into ad_tokens (watch_id, device_hash, token, expires_at)
  values (p_watch_id, p_device_hash, v_token, now() + interval '2 minutes');
  return v_token;
end;
$$;

-- ============================================================================
-- RPC: post_reason — the only way to create a reason.
-- Logged-in: 1000 chars (4000 for Pro/supporter), no ad token, one post
--   per leader per account. Anonymous: 280 chars, valid unused ad token,
--   one post per leader per device. Token is consumed (used_at = now()).
-- Collapse + label (Li, 2026-12-06): p_collapse_label carries the client
--   screen's verdict ('unsubstantiated' | 'vulgar' | 'personal_attack' |
--   'graphic' | null). A B-level post without a source publishes
--   COLLAPSED instead of being refused; only a direct violent threat is
--   refused, and that refusal happens client-side before this RPC.
-- NOTE (2026-12-06 Quote-Rebuttal): an 8th parameter p_rebutting_id was
-- added. PostgreSQL CREATE OR REPLACE cannot change a function's
-- parameter list, so drop the old 7-param signature first — otherwise
-- the old version survives as an overload and rebuttals break.
-- NOTE (2026-12-06 collapse): a 9th parameter p_collapse_label was
-- added the same way — the old 8-param signature must be dropped first.
-- NOTE (2026-12-06 auto-mute + dimensions): a 10th parameter
-- p_dimensions was added — drop the old 9-param signature first.
-- The function also refuses a banned device ('device_banned') or a
-- revoked account ('account_revoked') before inserting.
-- ============================================================================
drop function if exists public.post_reason(text, text, text, text, text, text, text, uuid, text);
create or replace function public.post_reason(
  p_leader_slug text, p_stance text, p_text text, p_original_lang text,
  p_source_url text, p_ad_token text, p_device_hash text,
  p_rebutting_id uuid default null,
  p_collapse_label text default null,
  p_dimensions text[] default '{}'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_leader uuid; v_uid uuid; v_limit int := 280; v_tier text; v_pro timestamptz;
  v_id uuid;
  v_target_stance text;
  v_collapsed boolean := false;
  v_dimensions text[] := '{}';
begin
  if p_stance not in ('positive','negative') then
    return jsonb_build_object('error', 'Invalid stance.');
  end if;
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
  -- The collapse label comes from the client screen (lib/moderation) or
  -- the AI moderate function; it only affects display (collapsed + label),
  -- never publishability. Only a direct violent threat is refused, and
  -- that refusal happens client-side before this RPC is called.
  if p_collapse_label is not null and p_collapse_label not in ('unsubstantiated','vulgar','personal_attack','graphic') then
    return jsonb_build_object('error', 'Invalid collapse label.');
  end if;
  v_collapsed := p_collapse_label is not null;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then
    return jsonb_build_object('error', 'Leader is not in the database yet — the seed has not been run.');
  end if;
  -- Quote-Rebuttal validation: the target must exist, belong to this same
  -- leader, and hold the OPPOSITE stance (a rebuttal always crosses camps).
  if p_rebutting_id is not null then
    select stance into v_target_stance from reasons
    where id = p_rebutting_id and leader_id = v_leader and status = 'published';
    if v_target_stance is null then
      return jsonb_build_object('error', 'The post you are rebutting no longer exists.');
    end if;
    if v_target_stance = p_stance then
      return jsonb_build_object('error', 'A rebuttal must oppose the post it rebuts — pick the opposite side.');
    end if;
  end if;
  v_uid := auth.uid();
  -- Auto-mute (Li, 2026-12-06): 3 strikes bans the device and revokes
  -- the account. A banned device or a revoked account cannot post.
  -- Checked here, before the ad token is consumed, so a banned user
  -- does not burn a token on a refused post.
  if exists (select 1 from banned_devices where device_hash = p_device_hash) then
    return jsonb_build_object('error', 'device_banned');
  end if;
  if v_uid is not null and exists (select 1 from accounts where id = v_uid and revoked = true) then
    return jsonb_build_object('error', 'account_revoked');
  end if;
  -- Dimensions: the client sends the user's manual picks, or the AI's
  -- auto-filing when the user picked none. Keep only the six known
  -- labels, at most 2, in the given order.
  select coalesce(array_agg(d), '{}') into v_dimensions
  from unnest(coalesce(p_dimensions, '{}')) as d
  where d in ('Economy','Diplomacy','Leadership','Public Trust','Social Policy','Communication');
  v_dimensions := v_dimensions[1:2];
  if v_uid is not null then
    select supporter_tier, pro_until into v_tier, v_pro from accounts where id = v_uid;
    if v_tier in ('supporter','pro') or (v_pro is not null and v_pro > now()) then v_limit := 4000;
    else v_limit := 1000; end if;
    if char_length(p_text) > v_limit then
      return jsonb_build_object('error', 'Post exceeds the ' || v_limit || '-character limit.');
    end if;
    if exists (select 1 from reasons where leader_id = v_leader and account_id = v_uid) then
      return jsonb_build_object('error', 'You have already posted on this leader. One post per person per leader.');
    end if;
  else
    if char_length(p_text) > 280 then
      return jsonb_build_object('error', 'Anonymous posts are limited to 280 characters.');
    end if;
    if p_ad_token is null then
      return jsonb_build_object('error', 'Please watch the 15-second ad first.');
    end if;
    if not exists (
      select 1 from ad_tokens
      where token = p_ad_token and device_hash = p_device_hash
        and used_at is null and expires_at > now()
    ) then
      return jsonb_build_object('error', 'Ad token is missing, expired or already used. Please watch the ad again.');
    end if;
    if exists (select 1 from reasons where leader_id = v_leader and device_hash = p_device_hash and account_id is null) then
      return jsonb_build_object('error', 'This device has already posted on this leader. One post per device per leader.');
    end if;
    update ad_tokens set used_at = now()
    where token = p_ad_token and device_hash = p_device_hash;
  end if;
  insert into reasons (leader_id, account_id, device_hash, stance, text, original_lang, source_url, status, rebutting_id, collapsed, collapse_label, dimensions)
  values (v_leader, v_uid, case when v_uid is null then p_device_hash else null end,
          p_stance, trim(p_text), p_original_lang, nullif(trim(coalesce(p_source_url,'')),''), 'published', p_rebutting_id, v_collapsed, p_collapse_label, v_dimensions)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label);
end;
$$;

-- ============================================================================
-- RPC: edit_reason — owner-only edit of text + source link (Li, 2026-12-06).
-- The STANCE cannot change (it is the vote). An edit re-runs the collapse
-- check on the client (collapseFor); this RPC trusts the client's collapse
-- label and only validates that it is in the allowed set — a direct
-- violent threat is refused client-side before this RPC is called (same
-- pattern as post_reason). edited_at is set on every successful edit.
-- NOTE: p_source_type is accepted for symmetry with the composer but not
-- stored — the reasons table has no source_type column; the client
-- re-detects the type from the URL on every render.
-- NOTE (2026-12-06 dimensions): a 7th parameter p_dimensions was added
-- (default null = keep the stored value). Drop the old 6-param
-- signature first, otherwise the old version survives as an overload.
-- ============================================================================
drop function if exists public.edit_reason(uuid, text, text, text, text, text);
create or replace function public.edit_reason(
  p_reason_id uuid, p_text text, p_source_url text, p_source_type text,
  p_collapse_label text, p_device_hash text,
  p_dimensions text[] default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_row reasons%rowtype;
  v_collapsed boolean := false;
  v_dimensions text[];
begin
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
  -- The collapse label comes from the client screen (lib/moderation) and
  -- only affects display (collapsed + label), never publishability. A
  -- direct violent threat is refused client-side before this RPC is
  -- called (see post_reason for the same pattern).
  if p_collapse_label is not null and p_collapse_label not in ('unsubstantiated','vulgar','personal_attack','graphic') then
    return jsonb_build_object('error', 'Invalid collapse label.');
  end if;
  v_collapsed := p_collapse_label is not null;
  select * into v_row from reasons where id = p_reason_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  -- Ownership: a logged-in user owns posts with account_id = their id;
  -- an anonymous post is owned by the device that posted it.
  v_uid := auth.uid();
  if v_uid is not null then
    if v_row.account_id is distinct from v_uid then
      return jsonb_build_object('error', 'You can only edit your own posts.');
    end if;
  else
    if v_row.account_id is not null or v_row.device_hash is distinct from p_device_hash then
      return jsonb_build_object('error', 'You can only edit your own posts.');
    end if;
  end if;
  -- Dimensions: null means "keep the stored value" (AI unavailable);
  -- otherwise store the AI's fresh classification (possibly empty),
  -- keeping only the six known labels, at most 2.
  if p_dimensions is not null then
    select coalesce(array_agg(d), '{}') into v_dimensions
    from unnest(p_dimensions) as d
    where d in ('Economy','Diplomacy','Leadership','Public Trust','Social Policy','Communication');
    v_dimensions := v_dimensions[1:2];
  end if;
  update reasons set
    text = trim(p_text),
    source_url = nullif(trim(coalesce(p_source_url, '')), ''),
    collapsed = v_collapsed,
    collapse_label = p_collapse_label,
    dimensions = coalesce(v_dimensions, dimensions),
    edited_at = now()
  where id = p_reason_id;
  return jsonb_build_object('id', p_reason_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label, 'edited_at', now());
end;
$$;

-- ============================================================================
-- RPC: delete_reason — owner-only delete (Li, 2026-12-06). Votes are
-- derived from posts, so the score recalculates automatically. Endorsements,
-- reports and rebuttal follow-ups cascade via FK; a rebuttal post quoting
-- this one survives with rebutting_id set to NULL (ON DELETE SET NULL) and
-- rebutting_deleted set to true, so its quote header renders "Original
-- post deleted" instead of the quote. Points already awarded are NOT
-- clawed back.
-- ============================================================================
create or replace function public.delete_reason(p_reason_id uuid, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_row reasons%rowtype;
begin
  select * into v_row from reasons where id = p_reason_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  -- Ownership: same rule as edit_reason.
  v_uid := auth.uid();
  if v_uid is not null then
    if v_row.account_id is distinct from v_uid then
      return jsonb_build_object('error', 'You can only delete your own posts.');
    end if;
  else
    if v_row.account_id is not null or v_row.device_hash is distinct from p_device_hash then
      return jsonb_build_object('error', 'You can only delete your own posts.');
    end if;
  end if;
  -- Mark rebuttals quoting this post: their target is gone, so the
  -- post card renders "Original post deleted" instead of the quote
  -- header (the FK then sets their rebutting_id to NULL).
  update reasons set rebutting_deleted = true where rebutting_id = p_reason_id;
  delete from reasons where id = p_reason_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.edit_reason(uuid, text, text, text, text, text, text[]) to anon, authenticated;
grant execute on function public.delete_reason(uuid, text) to anon, authenticated;

-- ============================================================================
-- RPC: toggle_endorsement — like/dislike, tap again to cancel.
-- Pays the author +15 once when a reason first reaches 10 likes.
-- ============================================================================
create or replace function public.toggle_endorsement(p_reason_id uuid, p_dir int, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_existing int; v_likes int; v_dislikes int;
  v_author uuid; v_like_count int;
begin
  if p_dir not in (1,-1) then return jsonb_build_object('error', 'Invalid vote.'); end if;
  if not exists (select 1 from reasons where id = p_reason_id) then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  v_uid := auth.uid();
  select dir into v_existing from endorsements where reason_id = p_reason_id
    and ((v_uid is not null and account_id = v_uid) or (v_uid is null and device_hash = p_device_hash and account_id is null));
  if v_existing = p_dir then
    delete from endorsements where reason_id = p_reason_id
      and ((v_uid is not null and account_id = v_uid) or (v_uid is null and device_hash = p_device_hash and account_id is null));
  elsif v_existing is not null then
    update endorsements set dir = p_dir where reason_id = p_reason_id
      and ((v_uid is not null and account_id = v_uid) or (v_uid is null and device_hash = p_device_hash and account_id is null));
  else
    insert into endorsements (reason_id, account_id, device_hash, dir)
    values (p_reason_id, v_uid, case when v_uid is null then p_device_hash else null end, p_dir);
  end if;
  select count(*) filter (where dir = 1), count(*) filter (where dir = -1)
    into v_likes, v_dislikes from endorsements where reason_id = p_reason_id;
  -- +15 to the author the first time a reason reaches 10 likes.
  if v_likes >= 10 then
    select account_id into v_author from reasons where id = p_reason_id;
    if v_author is not null and not exists (
      select 1 from contribution_events
      where reason_id = p_reason_id and kind = 'liked-reason'
    ) then
      perform award_points(v_author, 'liked-reason', 15, p_reason_id,
        'Reason reached 10 likes');
    end if;
  end if;
  return jsonb_build_object('likes', v_likes, 'dislikes', v_dislikes);
end;
$$;

-- ============================================================================
-- RPC: add_rebuttal — follow-up. kind 'support' (same side) or
-- 'rebuttal' (other side). Follow-ups never count toward PROS%.
-- ============================================================================
create or replace function public.add_rebuttal(
  p_reason_id uuid, p_kind text, p_text text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_id uuid;
begin
  if p_kind not in ('support','rebuttal') then
    return jsonb_build_object('error', 'Invalid follow-up kind.');
  end if;
  if char_length(trim(p_text)) < 3 or char_length(p_text) > 500 then
    return jsonb_build_object('error', 'Follow-ups are 3–500 characters.');
  end if;
  if not exists (select 1 from reasons where id = p_reason_id) then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  v_uid := auth.uid();
  insert into rebuttals (reason_id, account_id, device_hash, kind, text)
  values (p_reason_id, v_uid, case when v_uid is null then p_device_hash else null end,
          p_kind, trim(p_text))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- ============================================================================
-- RPC: report_reason — one report per device per reason; owner reviews.
-- ============================================================================
create or replace function public.report_reason(p_reason_id uuid, p_reason text, p_device_hash text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into reports (reason_id, device_hash, reason)
  values (p_reason_id, p_device_hash, nullif(trim(coalesce(p_reason,'')), ''))
  on conflict (reason_id, device_hash) do nothing;
end;
$$;

-- ============================================================================
-- RPCs: Trojan Horse / stance-mismatch enforcement (Li, 2026-12-06).
-- record_violation: 2 consecutive stance mismatches on one device = 1
-- 'mismatch' violation for the CALLER's own account/device; returns that
-- account/device's total violation count AND whether this call triggered
-- the ban. Automatic 3-strike ban (migration 0008): at 3 total
-- violations the device is inserted into banned_devices and a logged-in
-- account is set revoked = true. The count covers BOTH the account's
-- rows and this device's rows, so logging out cannot dodge it.
-- wrong_stance_count: how many 'wrong_stance' reports a reason has.
-- hide_reason: hides a reason after the re-review AND records 1
-- 'wrong_stance' violation against the reason's AUTHOR (not the caller).
-- Server-side guard: refuses unless the reason has >= 3 reports.
-- check_ban_status / unban_device / unban_account: login-time ban
-- check, and the owner-only unbans.
-- ============================================================================
create or replace function public.record_violation(p_kind text, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_count int; v_muted boolean := false; v_already_banned boolean := false;
begin
  v_uid := auth.uid();
  insert into violations (account_id, device_hash, kind)
  values (v_uid, case when v_uid is null then p_device_hash else null end, p_kind);
  -- Count BOTH the account's rows and this device's rows, so a user
  -- cannot dodge the count by logging out: anonymous violations on
  -- this device were recorded under the device hash, logged-in ones
  -- under the account id.
  select count(*) into v_count from violations
  where (v_uid is not null and (account_id = v_uid or device_hash = p_device_hash))
     or (v_uid is null and device_hash = p_device_hash);
  if v_count >= 3 then
    select exists (select 1 from banned_devices where device_hash = p_device_hash)
      into v_already_banned;
    insert into banned_devices (device_hash, reason)
    values (p_device_hash, '3 violations')
    on conflict (device_hash) do nothing;
    if v_uid is not null then
      update accounts set revoked = true where id = v_uid;
    end if;
    -- muted is true only when THIS call triggered the ban (not when
    -- the device was already banned by an earlier call).
    v_muted := not v_already_banned;
  end if;
  return jsonb_build_object('count', v_count, 'muted', v_muted);
end;
$$;

-- ============================================================================
-- RPC: check_ban_status — lets the client check, at login, whether this
-- device is banned or the signed-in account is revoked. Security
-- definer because banned_devices has RLS enabled with no select policy
-- (direct reads return nothing); accounts self-read would work, but
-- one call for both keeps the login check to a single round trip.
-- ============================================================================
create or replace function public.check_ban_status(p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_banned boolean; v_revoked boolean;
begin
  v_uid := auth.uid();
  select exists (select 1 from banned_devices where device_hash = p_device_hash) into v_banned;
  select coalesce((select revoked from accounts where id = v_uid), false) into v_revoked;
  return jsonb_build_object('device_banned', v_banned, 'account_revoked', v_revoked);
end;
$$;

-- ============================================================================
-- RPCs: unban_device / unban_account — owner-only. Undo a 3-strike ban.
-- Unbanning the device does NOT un-revoke the account and vice versa;
-- the owner unbans each side separately.
-- ============================================================================
create or replace function public.unban_device(p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can unban devices.');
  end if;
  delete from banned_devices where device_hash = p_device_hash;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.unban_account(p_account_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can unban accounts.');
  end if;
  update accounts set revoked = false where id = p_account_id;
  if not found then return jsonb_build_object('error', 'Account not found.'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.wrong_stance_count(p_reason_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  select count(*) into v_count from reports
  where reason_id = p_reason_id and reason = 'wrong_stance';
  return jsonb_build_object('count', v_count);
end;
$$;

create or replace function public.hide_reason(p_reason_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count int; v_account uuid; v_device text;
begin
  select count(*) into v_count from reports
  where reason_id = p_reason_id and reason = 'wrong_stance';
  if v_count < 3 then
    return jsonb_build_object('error', 'Not enough wrong-stance reports to hide this reason.');
  end if;
  update reasons set hidden = true where id = p_reason_id
  returning account_id, device_hash into v_account, v_device;
  if not found then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  insert into violations (account_id, device_hash, kind)
  values (v_account, v_device, 'wrong_stance');
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================================
-- RPC: add_tag / vote_tag — tags in the author's own language.
-- The creator's vote counts as the first vote. 3 votes light a tag up;
-- the top 3 tags by votes under a figure earn the gold badge (client).
-- Translation into the 18 UI languages needs a translation service key:
-- until one is configured, labels are stored in the original language
-- only and shown as written — never machine-invented.
-- ============================================================================
create or replace function public.add_tag(
  p_leader_slug text, p_label text, p_lang text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_leader uuid; v_uid uuid; v_id uuid;
begin
  if char_length(trim(p_label)) < 2 or char_length(p_label) > 40 then
    return jsonb_build_object('error', 'Tags are 2–40 characters.');
  end if;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  v_uid := auth.uid();
  insert into tags (leader_id, original_label, original_lang, labels, created_by)
  values (v_leader, trim(p_label), p_lang, jsonb_build_object(p_lang, trim(p_label)), v_uid)
  returning id into v_id;
  insert into tag_votes (tag_id, account_id, device_hash)
  values (v_id, v_uid, case when v_uid is null then p_device_hash else null end)
  on conflict do nothing;
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.vote_tag(p_tag_id uuid, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_exists boolean; v_count int;
begin
  if not exists (select 1 from tags where id = p_tag_id) then
    return jsonb_build_object('error', 'Tag not found.');
  end if;
  v_uid := auth.uid();
  select exists (select 1 from tag_votes where tag_id = p_tag_id
    and ((v_uid is not null and account_id = v_uid) or (v_uid is null and device_hash = p_device_hash and account_id is null)))
  into v_exists;
  if v_exists then
    delete from tag_votes where tag_id = p_tag_id
      and ((v_uid is not null and account_id = v_uid) or (v_uid is null and device_hash = p_device_hash and account_id is null));
  else
    insert into tag_votes (tag_id, account_id, device_hash)
    values (p_tag_id, v_uid, case when v_uid is null then p_device_hash else null end);
  end if;
  select count(*)::int into v_count from tag_votes where tag_id = p_tag_id;
  return jsonb_build_object('votes', v_count);
end;
$$;

-- ============================================================================
-- RPC: submit_nomination — login required. Daily cap 3 for new accounts;
-- certified contributors (5 valid nominations) have no cap.
-- ============================================================================
create or replace function public.submit_nomination(
  p_name text, p_wiki_url text, p_wikidata_id text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_certified boolean; v_today int; v_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then return jsonb_build_object('error', 'Please log in to nominate a figure.'); end if;
  if char_length(trim(p_name)) < 2 then return jsonb_build_object('error', 'Enter a name or a Wikipedia link.'); end if;
  if p_wikidata_id is not null and exists (
    select 1 from figure_nominations where wikidata_id = p_wikidata_id and status <> 'rejected'
  ) then
    return jsonb_build_object('error', 'This figure has already been nominated (same Wikidata QID).');
  end if;
  if exists (select 1 from leaders where wikidata_id = p_wikidata_id) then
    return jsonb_build_object('error', 'This figure is already in the directory.');
  end if;
  select certified into v_certified from accounts where id = v_uid;
  if coalesce(v_certified, false) = false then
    select count(*)::int into v_today from figure_nominations
    where submitter = v_uid and created_at >= date_trunc('day', now());
    if v_today >= 3 then
      return jsonb_build_object('error', 'Daily nomination limit reached (3 per day). After 5 valid nominations you become a Certified Contributor and the limit is lifted.');
    end if;
  end if;
  insert into figure_nominations (submitter, name, wiki_url, wikidata_id)
  values (v_uid, trim(p_name), nullif(trim(coalesce(p_wiki_url,'')),''), nullif(trim(coalesce(p_wikidata_id,'')), ''))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- Owner-only: approve / reject a nomination. Approval pays +20 points,
-- counts toward certification (5 valid nominations -> certified).
create or replace function public.review_nomination(
  p_nomination_id uuid, p_approve boolean, p_note text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_submitter uuid; v_valid int;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review nominations.');
  end if;
  update figure_nominations
  set status = case when p_approve then 'approved' else 'rejected' end,
      review_note = p_note
  where id = p_nomination_id and status = 'pending'
  returning submitter into v_submitter;
  if v_submitter is null then return jsonb_build_object('error', 'Nomination not found or already reviewed.'); end if;
  if p_approve then
    perform award_points(v_submitter, 'nomination', 20, null, 'Valid nomination approved');
    update accounts set nominations = nominations + 1 where id = v_submitter;
    select nominations into v_valid from accounts where id = v_submitter;
    if v_valid >= 5 then
      update accounts set certified = true where id = v_submitter;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================================
-- RPC: suggest_portrait — logged-in user suggests a Wikimedia file
-- (PD / CC0 / CC BY / CC BY-SA only; never a local upload).
-- 'AI-generated' is allowed too (Li, 2026-12-06): an AI portrait avoids
-- copyright problems for figures with no Wikipedia page / no free portrait,
-- but the owner must verify it resembles the real person and is not
-- deliberately uglified before approving.
-- Owner-only approve_portrait applies it and pays the suggester +10.
-- On approval the contributor's display name is stored on
-- leaders.photo_contributor (shown on the leader page for AI portraits).
-- AI style (Li, 2026-12-06 18:50 — REVERSES the photorealistic rule):
-- a faithful likeness in a clearly illustrated / artistic portrait
-- style, never a photorealistic fake photo, never a cartoon or
-- caricature, no fake news scenes, text-to-image only. Before
-- approving, the owner's client calls the review-portrait Edge Function
-- (supabase/functions/review-portrait) and only proceeds when it
-- passes. revoke_portrait (below) removes an approved portrait and
-- claws back the +10 (never below 0).
-- ============================================================================
create or replace function public.suggest_portrait(
  p_leader_slug text, p_photo_file text, p_license text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_leader uuid; v_uid uuid; v_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then return jsonb_build_object('error', 'Please log in to suggest a portrait.'); end if;
  if p_license not in ('Public domain','CC0','CC BY','CC BY-SA','AI-generated') then
    return jsonb_build_object('error', 'Portraits must be public domain, CC0, CC BY, CC BY-SA or AI-generated.');
  end if;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  insert into portrait_suggestions (leader_id, suggested_by, photo_file, license)
  values (v_leader, v_uid, trim(p_photo_file), p_license)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.approve_portrait(p_suggestion_id uuid, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_row portrait_suggestions; v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review portraits.');
  end if;
  select * into v_row from portrait_suggestions where id = p_suggestion_id and status = 'pending';
  if v_row is null then return jsonb_build_object('error', 'Suggestion not found or already reviewed.'); end if;
  update portrait_suggestions
  set status = case when p_approve then 'approved' else 'rejected' end
  where id = p_suggestion_id;
  if p_approve then
    select display_name into v_name from accounts where id = v_row.suggested_by;
    update leaders set photo_url = v_row.photo_file, photo_license = v_row.license, photo_contributor = v_name
    where id = v_row.leader_id;
    perform award_points(v_row.suggested_by, 'portrait', 10, null, 'Portrait approved (PD/CC0/CC BY/AI-generated)');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- RPC: revoke_portrait — owner-only. Removes an approved portrait from
-- a leader and claws back the +10 portrait points from the contributor
-- (never below 0). The suggestion row stays 'approved' (the status
-- check only allows pending/approved/rejected). Errors when the leader
-- has no photo, which also prevents a double-deduction.
create or replace function public.revoke_portrait(p_leader_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_leader uuid; v_photo text; v_suggester uuid; v_points int; v_deduct int;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can revoke portraits.');
  end if;
  select id, photo_url into v_leader, v_photo from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  if v_photo is null then return jsonb_build_object('error', 'This leader has no portrait to revoke.'); end if;
  select suggested_by into v_suggester from portrait_suggestions
  where leader_id = v_leader and photo_file = v_photo and status = 'approved'
  order by created_at desc limit 1;
  update leaders set photo_url = null, photo_license = null, photo_contributor = null
  where id = v_leader;
  if v_suggester is not null then
    select points into v_points from accounts where id = v_suggester;
    v_deduct := least(10, coalesce(v_points, 0));
    if v_deduct > 0 then
      perform award_points(v_suggester, 'portrait_revoke', -v_deduct, null, 'Portrait revoked: ' || p_leader_slug);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- RPC: set_underlight — owner-only (migration 0015). Set or clear a
-- leader's bottom-lit "negative" portrait URL (NULL/empty clears it).
-- No AI review: the owner uploads it himself.
create or replace function public.set_underlight(p_leader_slug text, p_underlight_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_leader uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can set underlight photos.');
  end if;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  update leaders set underlight_url = nullif(trim(coalesce(p_underlight_url, '')), '')
  where id = v_leader;
  return jsonb_build_object('ok', true);
end;
$$;

-- RPC: list_users — owner-only (migration 0016). Every registered
-- account, newest first. Accounts are self-read only by RLS, so the
-- owner needs this SECURITY DEFINER RPC to see other users. Emails
-- are shown ONLY to the owner, inside /admin.
create or replace function public.list_users()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can list users.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select id, email, display_name, points, nominations, certified,
              revoked, is_owner, pro_until, supporter_tier, created_at
       from accounts
     ) t),
    '[]'::jsonb
  );
end;
$$;

-- RPC: admin_set_user — owner-only (migration 0016). Set only the
-- fields passed (NULL = no change). p_pro_days: NULL = no change,
-- 0 = revoke Pro, > 0 = grant/extend Pro by that many days. The owner
-- can never change their own is_owner flag. Every change is logged
-- to admin_activity. Levels are computed from points, so setting
-- points sets the level (100+ Gold Star, 30+ Silver Star, else Bronze Star).
create or replace function public.admin_set_user(
  p_account_id uuid,
  p_points int default null,
  p_certified boolean default null,
  p_revoked boolean default null,
  p_is_owner boolean default null,
  p_pro_days int default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_row accounts%rowtype; v_changes text[] := '{}';
  v_new_pro timestamptz;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can change users.');
  end if;
  select * into v_row from accounts where id = p_account_id;
  if v_row.id is null then return jsonb_build_object('error', 'User not found.'); end if;
  if p_is_owner is not null and p_account_id = v_uid then
    return jsonb_build_object('error', 'You cannot change your own owner flag.');
  end if;
  if p_points is not null then
    if p_points < 0 then return jsonb_build_object('error', 'Points cannot be negative.'); end if;
    if p_points <> v_row.points then
      v_changes := array_append(v_changes, 'points ' || v_row.points || ' -> ' || p_points);
    end if;
  end if;
  if p_certified is not null and p_certified <> v_row.certified then
    v_changes := array_append(v_changes, case when p_certified then 'certified: granted' else 'certified: revoked' end);
  end if;
  if p_revoked is not null and p_revoked <> v_row.revoked then
    v_changes := array_append(v_changes, case when p_revoked then 'account: banned' else 'account: unbanned' end);
  end if;
  if p_is_owner is not null and p_is_owner <> v_row.is_owner then
    v_changes := array_append(v_changes, case when p_is_owner then 'owner: granted' else 'owner: removed' end);
  end if;
  v_new_pro := v_row.pro_until;
  if p_pro_days is not null then
    if p_pro_days = 0 then
      v_new_pro := null;
      if v_row.pro_until is not null then v_changes := array_append(v_changes, 'Pro: revoked'); end if;
    elsif p_pro_days > 0 then
      v_new_pro := greatest(now(), coalesce(v_row.pro_until, now())) + make_interval(days => p_pro_days);
      v_changes := array_append(v_changes, 'Pro: +' || p_pro_days || ' days');
    else
      return jsonb_build_object('error', 'Pro days must be 0 or more.');
    end if;
  end if;
  if array_length(v_changes, 1) is null then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;
  update accounts
  set points = coalesce(p_points, points),
      certified = coalesce(p_certified, certified),
      revoked = coalesce(p_revoked, revoked),
      is_owner = coalesce(p_is_owner, is_owner),
      pro_until = v_new_pro
  where id = p_account_id;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('user_updated', 'owner',
          'User ' || v_row.display_name || ' (' || v_row.email || '): ' || array_to_string(v_changes, '; '),
          'account', v_row.email);
  return jsonb_build_object('ok', true, 'changed', true);
end;
$$;

-- ============================================================================
-- RPC: redeem_pro — 100 points = 30 days of Pro. Points are spent
-- (a -100 ledger entry), pro_until extends 30 days from now or from the
-- current expiry, whichever is later. Points can never buy votes or
-- ranking — they only redeem Pro time.
-- ============================================================================
create or replace function public.redeem_pro()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_points int; v_until timestamptz;
begin
  v_uid := auth.uid();
  if v_uid is null then return jsonb_build_object('error', 'Please log in first.'); end if;
  select points, pro_until into v_points, v_until from accounts where id = v_uid;
  if coalesce(v_points, 0) < 100 then
    return jsonb_build_object('error', 'You need ' || (100 - coalesce(v_points,0)) || ' more points (100 points = 30 days Pro).');
  end if;
  perform award_points(v_uid, 'redeem-pro', -100, null, 'Redeemed 30 days Pro');
  update accounts
  set pro_until = greatest(coalesce(pro_until, now()), now()) + interval '30 days'
  where id = v_uid
  returning pro_until into v_until;
  return jsonb_build_object('pro_until', v_until);
end;
$$;

-- Grant execute on the RPCs to anon + authenticated (RLS + SECURITY
-- DEFINER checks inside each function still apply).
grant execute on function public.is_owner(uuid) to anon, authenticated;
grant execute on function public.award_points(uuid, text, int, uuid, text) to authenticated;
grant execute on function public.check_registration_limit(text) to anon, authenticated;
grant execute on function public.log_registration(text, citext) to anon, authenticated;
grant execute on function public.start_ad_watch(text, text) to anon, authenticated;
grant execute on function public.issue_ad_token(uuid, text) to anon, authenticated;
grant execute on function public.post_reason(text, text, text, text, text, text, text, uuid, text, text[]) to anon, authenticated;
grant execute on function public.toggle_endorsement(uuid, int, text) to anon, authenticated;
grant execute on function public.add_rebuttal(uuid, text, text, text) to anon, authenticated;
grant execute on function public.report_reason(uuid, text, text) to anon, authenticated;
grant execute on function public.record_violation(text, text) to anon, authenticated;
grant execute on function public.check_ban_status(text) to anon, authenticated;
grant execute on function public.unban_device(text) to authenticated;
grant execute on function public.unban_account(uuid) to authenticated;
grant execute on function public.wrong_stance_count(uuid) to anon, authenticated;
grant execute on function public.hide_reason(uuid) to anon, authenticated;
grant execute on function public.add_tag(text, text, text, text) to anon, authenticated;
grant execute on function public.vote_tag(uuid, text) to anon, authenticated;
grant execute on function public.submit_nomination(text, text, text, text) to authenticated;
grant execute on function public.review_nomination(uuid, boolean, text) to authenticated;
grant execute on function public.suggest_portrait(text, text, text, text) to authenticated;
grant execute on function public.approve_portrait(uuid, boolean) to authenticated;
grant execute on function public.revoke_portrait(text) to authenticated;
grant execute on function public.set_underlight(text, text) to authenticated;
grant execute on function public.list_users() to authenticated;
grant execute on function public.admin_set_user(uuid, int, boolean, boolean, boolean, int) to authenticated;
grant execute on function public.redeem_pro() to authenticated;

-- Table grants (fix 2026-12-06: without these, PostgREST returns
-- 403 Forbidden on /rest/v1/accounts, loadProfile fails silently and
-- login looks successful but Profile stays on "Please log in").
-- RLS policies alone do not grant access; the roles need the privileges.
grant select on leaders to anon, authenticated;
grant select, insert, update on accounts to authenticated;
grant select on reasons to anon, authenticated;
grant select on rebuttals to anon, authenticated;
grant select on endorsements to anon, authenticated;
grant select on tags to anon, authenticated;
grant select on tag_votes to anon, authenticated;
grant select on translations to anon, authenticated;
grant select on contribution_events to authenticated;
grant select on figure_nominations to authenticated;
grant select on portrait_suggestions to authenticated;
-- service_role (seed scripts) needs table privileges too: RLS bypass
-- alone is not enough, otherwise seed-leaders.mjs fails with
-- "permission denied for table leaders" (fixed live 2026-12-06).
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
