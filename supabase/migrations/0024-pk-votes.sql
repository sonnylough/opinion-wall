-- Opinion Wall — weekly PK Events (Li, 2026-12-10).
-- One PK per week: users vote for ONE of the two leaders (one vote per
-- device per event) and comment on the matchup. Event metadata lives in
-- src/data/pk-events.ts (static file) — NOT in the DB — so this
-- migration only creates the votes + comments tables and the RPCs.
--
-- KNOWN LIMITS (by design, documented for the owner):
--   * Event liveness is enforced CLIENT-side (the PK page disables
--     voting outside the event's start/end dates). The RPCs cannot
--     check the static event file, so they validate only that the
--     leader exists, the caller is not banned, and the caller has not
--     already voted/commented. A forged client could vote on an ended
--     event; the stakes are a wrong count on a finished PK. If that
--     ever matters, add a pk_events DB table and check it here.
--   * No ad-token check on PK comments: ads are disabled site-wide
--     (ADS_DISABLED, migration 0023). If ads are re-enabled, add the
--     same ad-token check post_reason uses to post_pk_comment.
--   * One vote / one comment per device per event (unique indexes
--     below). A logged-in user who also votes logged-out on the same
--     device is caught by the RPC's dual check (account OR device);
--     the indexes are the backstop for races.
-- Run this whole file in the Supabase SQL editor (owner's job). The
-- frontend degrades gracefully until it is run: the PK page still
-- renders the matchup + leader ratings and says voting is being set
-- up. Re-running is safe (IF NOT EXISTS / CREATE OR REPLACE).

create table if not exists pk_votes (
  id uuid primary key default gen_random_uuid(),
  event_slug text not null,
  leader_slug text not null,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  created_at timestamptz not null default now(),
  unique (event_slug, account_id),
  unique (event_slug, device_hash)
);

create table if not exists pk_comments (
  id uuid primary key default gen_random_uuid(),
  event_slug text not null,
  -- The side the commenter backs (nullable = no side picked).
  leader_slug text,
  account_id uuid references accounts(id) on delete set null,
  device_hash text,
  text text not null,
  original_lang text not null default 'en',
  status text not null default 'published' check (status in ('published','pending','blocked')),
  -- Collapse + label (same model as reasons, Li 2026-12-06):
  -- problematic comments publish collapsed + labeled, never deleted.
  -- Only a direct violent threat is refused, client-side, before this
  -- RPC is called.
  collapsed boolean not null default false,
  collapse_label text check (collapse_label is null or collapse_label in ('unsubstantiated','vulgar','personal_attack','graphic')),
  created_at timestamptz not null default now(),
  unique (event_slug, account_id),
  unique (event_slug, device_hash)
);

create index if not exists pk_votes_event_idx on pk_votes(event_slug, leader_slug);
create index if not exists pk_comments_event_idx on pk_comments(event_slug, created_at desc);

alter table pk_votes enable row level security;
alter table pk_comments enable row level security;

-- Public reads only. Writes go through the SECURITY DEFINER RPCs
-- below (no direct insert/update/delete policy), same as reasons.
drop policy if exists "pk_votes public read" on pk_votes;
create policy "pk_votes public read" on pk_votes for select using (true);
drop policy if exists "pk_comments public read" on pk_comments;
create policy "pk_comments public read" on pk_comments for select using (status = 'published');

-- ============================================================================
-- cast_pk_vote — one vote per device/account per event.
-- ============================================================================
create or replace function public.cast_pk_vote(
  p_event_slug text, p_leader_slug text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
begin
  if p_event_slug is null or char_length(trim(p_event_slug)) = 0 then
    return jsonb_build_object('error', 'Invalid event.');
  end if;
  if p_leader_slug is null or char_length(trim(p_leader_slug)) = 0 then
    return jsonb_build_object('error', 'Invalid leader.');
  end if;
  -- The leader must exist (the client only offers the event's two).
  if not exists (select 1 from leaders where slug = p_leader_slug) then
    return jsonb_build_object('error', 'Leader is not in the database yet.');
  end if;
  v_uid := auth.uid();
  -- 3-strike ban (Li, 2026-12-06): a banned device / revoked account
  -- cannot vote.
  if exists (select 1 from banned_devices where device_hash = p_device_hash) then
    return jsonb_build_object('error', 'device_banned');
  end if;
  if v_uid is not null and exists (select 1 from accounts where id = v_uid and revoked = true) then
    return jsonb_build_object('error', 'account_revoked');
  end if;
  -- One vote per device per event (checked by account OR device, so a
  -- logged-in vote and a logged-out vote from the same device do not
  -- both count; the unique indexes are the backstop for races).
  if exists (
    select 1 from pk_votes where event_slug = p_event_slug
    and ((v_uid is not null and account_id = v_uid)
      or (v_uid is null and device_hash = p_device_hash and account_id is null))
  ) then
    return jsonb_build_object('already_voted', true);
  end if;
  begin
    insert into pk_votes (event_slug, leader_slug, account_id, device_hash)
    values (p_event_slug, p_leader_slug, v_uid,
            case when v_uid is null then p_device_hash else null end);
  exception when unique_violation then
    return jsonb_build_object('already_voted', true);
  end;
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================================
-- post_pk_comment — one comment per device/account per event.
-- Mirrors post_reason's limits and ban checks (no ad token: ads are
-- disabled site-wide, migration 0023).
-- ============================================================================
create or replace function public.post_pk_comment(
  p_event_slug text, p_leader_slug text, p_text text,
  p_original_lang text, p_device_hash text,
  p_collapse_label text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_limit int := 280; v_tier text; v_pro timestamptz;
  v_id uuid; v_collapsed boolean := false;
begin
  if p_event_slug is null or char_length(trim(p_event_slug)) = 0 then
    return jsonb_build_object('error', 'Invalid event.');
  end if;
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
  if p_collapse_label is not null and p_collapse_label not in ('unsubstantiated','vulgar','personal_attack','graphic') then
    return jsonb_build_object('error', 'Invalid collapse label.');
  end if;
  v_collapsed := p_collapse_label is not null;
  -- The side, when picked, must be a real leader.
  if p_leader_slug is not null and not exists (select 1 from leaders where slug = p_leader_slug) then
    return jsonb_build_object('error', 'Leader is not in the database yet.');
  end if;
  v_uid := auth.uid();
  if exists (select 1 from banned_devices where device_hash = p_device_hash) then
    return jsonb_build_object('error', 'device_banned');
  end if;
  if v_uid is not null and exists (select 1 from accounts where id = v_uid and revoked = true) then
    return jsonb_build_object('error', 'account_revoked');
  end if;
  if v_uid is not null then
    select supporter_tier, pro_until into v_tier, v_pro from accounts where id = v_uid;
    if v_tier in ('supporter','pro') or (v_pro is not null and v_pro > now()) then v_limit := 4000;
    else v_limit := 1000; end if;
    if char_length(p_text) > v_limit then
      return jsonb_build_object('error', 'Comment exceeds the ' || v_limit || '-character limit.');
    end if;
    if exists (select 1 from pk_comments where event_slug = p_event_slug and account_id = v_uid) then
      return jsonb_build_object('error', 'already_commented');
    end if;
  else
    if char_length(p_text) > 280 then
      return jsonb_build_object('error', 'Anonymous comments are limited to 280 characters.');
    end if;
    if exists (select 1 from pk_comments where event_slug = p_event_slug and device_hash = p_device_hash and account_id is null) then
      return jsonb_build_object('error', 'already_commented');
    end if;
  end if;
  insert into pk_comments (event_slug, leader_slug, account_id, device_hash, text, original_lang, status, collapsed, collapse_label)
  values (p_event_slug, p_leader_slug, v_uid,
          case when v_uid is null then p_device_hash else null end,
          trim(p_text), coalesce(nullif(trim(p_original_lang), ''), 'en'),
          'published', v_collapsed, p_collapse_label)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'collapsed', v_collapsed);
exception when unique_violation then
  return jsonb_build_object('error', 'already_commented');
end;
$$;

-- ============================================================================
-- delete_pk_comment — delete your own comment (device must match).
-- ============================================================================
create or replace function public.delete_pk_comment(
  p_comment_id uuid, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_row pk_comments%rowtype;
begin
  select * into v_row from pk_comments where id = p_comment_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Comment not found.');
  end if;
  v_uid := auth.uid();
  if v_uid is not null then
    if v_row.account_id is distinct from v_uid then
      return jsonb_build_object('error', 'You can only delete your own comments.');
    end if;
  else
    if v_row.account_id is not null or v_row.device_hash is distinct from p_device_hash then
      return jsonb_build_object('error', 'You can only delete your own comments.');
    end if;
  end if;
  delete from pk_comments where id = p_comment_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.cast_pk_vote(text, text, text) to anon, authenticated;
grant execute on function public.post_pk_comment(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.delete_pk_comment(uuid, text) to anon, authenticated;
