-- Opinion Wall — migration 0008: automatic 3-strike ban + AI dimension auto-filing
-- (Li, 2026-12-06). Run in the Supabase SQL Editor AFTER 0007, BEFORE
-- pushing the frontend that uses it. Idempotent: safe to run twice.
--
-- 1) Automatic 3-strike ban (auto-mute). Violations were only RECORDED
--    before (migration 0006); nothing enforced them. Now:
--    - record_violation counts the caller's total (account rows + this
--      device's rows, so logging out cannot dodge the count) and, at 3,
--      inserts the device into banned_devices and sets accounts.revoked
--      = true (new column). It returns {count, muted} — muted is true
--      when THIS call triggered the ban.
--    - post_reason refuses a banned device ('device_banned') or a
--      revoked account ('account_revoked') before inserting.
--    - check_ban_status lets the client check both at login.
--    - unban_device / unban_account (owner-only) undo a ban.
-- 2) AI hexagon-dimension auto-filing. reasons.dimensions (text[] of the
--    six display labels: Economy, Diplomacy, Leadership, Public Trust,
--    Social Policy, Communication) is filled by the AI moderate function
--    when the user picked no dimensions; a manual pick always wins
--    (the client decides — the server just stores what it is given).
--    post_reason gains p_dimensions (10th param, default '{}');
--    edit_reason gains p_dimensions (7th param, default null = keep the
--    stored value; the client passes the AI's fresh classification).
--    When the AI is unavailable the client passes nothing and the
--    dimensions stay empty — nothing breaks.
-- Terminology (Li, 2026-12-06): enforcement is a BAN, not a "mute"
-- (banned_devices, revoked). The ad player's mute/unmute button is
-- audio muting and is unrelated.

alter table accounts add column if not exists revoked boolean not null default false;
alter table reasons add column if not exists dimensions text[] not null default '{}';

-- ============================================================================
-- RPC: record_violation — extended (was migration 0006). Inserts 1
-- violation for the CALLER's own account (logged in) or device
-- (anonymous), counts the caller's total, and at 3 strikes bans the
-- device + revokes the account. Returns {count, muted}.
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

-- ============================================================================
-- RPC: post_reason — extended (was 9 params). Now refuses a banned
-- device ('device_banned') or a revoked account ('account_revoked')
-- before inserting, and stores dimensions (10th param, default '{}').
-- PostgreSQL CREATE OR REPLACE cannot change a function's parameter
-- list, so drop the old 9-param signature first — otherwise the old
-- version survives as an overload and the ban check never runs.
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
-- RPC: edit_reason — extended (was 6 params). Now stores dimensions
-- (7th param, default null = keep the stored value). The client passes
-- the AI's fresh classification on every edit; when the AI is
-- unavailable it passes null and the dimensions are untouched.
-- Drop the old 6-param signature first (same overload reason as above).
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

grant execute on function public.check_ban_status(text) to anon, authenticated;
grant execute on function public.unban_device(text) to authenticated;
grant execute on function public.unban_account(uuid) to authenticated;
grant execute on function public.post_reason(text, text, text, text, text, text, text, uuid, text, text[]) to anon, authenticated;
grant execute on function public.edit_reason(uuid, text, text, text, text, text, text[]) to anon, authenticated;
