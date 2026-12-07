-- Opinion Wall — complete review pipeline: audit trail for every
-- reason decision (Li, 2026-12-07).
--
-- The gaps this closes (all verified before writing):
--  1. No audit trail for reason decisions: the moderate function logs
--     nothing, post_reason / edit_reason log nothing, record_violation
--     and hide_reason log nothing — so the Activity feed could not
--     show review decisions for reasons.
--  2. hide_reason records a 'wrong_stance' violation directly WITHOUT
--     the 3-strike auto-ban count — an author reaching 3 strikes
--     through wrong-stance hides was never auto-banned.
--  3. The owner could not overturn an AI collapse — there was no
--     un-collapse action; the only owner action on a post was
--     hide-via-report (which needs a report first).
--
-- What this migration does (all bodies reproduced faithfully from
-- schema.sql / migration 0008 — only the audit inserts and the ban
-- logic in hide_reason are new; no moderation rule changes):
--  1. post_reason — unchanged behaviour, PLUS one admin_activity row
--     (kind 'reason_collapsed', actor 'auto') when the inserted post
--     is collapsed. This logs collapses exactly once, for both AI and
--     client-screen collapses. The moderate function deliberately does
--     NOT log collapses, so there is no duplicate.
--  2. edit_reason — unchanged behaviour, PLUS one admin_activity row
--     (kind 'reason_collapse_changed', actor 'auto') when the edit
--     changes the collapsed state or the collapse_label.
--  3. record_violation — unchanged behaviour, PLUS one admin_activity
--     row (kind 'device_banned', actor 'auto') when THIS call triggers
--     the ban. NOT every violation is logged (the RPC is callable by
--     anon — feed spam).
--  4. hide_reason — the 3-strike auto-ban logic added (same count+ban
--     as record_violation: count the author's violations across
--     account and device; at >= 3 insert banned_devices + revoke the
--     account), PLUS an admin_activity row for the hide (kind
--     'reason_hidden', actor 'auto') and, when a ban triggers, a
--     'device_banned' row.
--  5. set_reason_collapsed(p_reason_id, p_collapsed) — NEW owner-only
--     RPC: overturn a collapse (or collapse a post manually). Un-
--     collapsing clears collapse_label; collapsing keeps the existing
--     label. Logs an admin_activity row (kind
--     'reason_collapse_changed', actor 'owner').
--  6. list_collapsed_reasons() — NEW owner-only RPC: the newest 50
--     non-hidden reasons with collapsed = true (id, leader slug/name,
--     stance, text excerpt, collapse_label, created_at) for the
--     /admin Reviews queue.
--
-- The activity inserts are guarded by an admin_activity existence
-- check, so this migration is safe to run even if 0012 (which creates
-- the table) has not run yet — the posts still go through, only the
-- log row is skipped. Run in the Supabase SQL Editor (after 0011 and
-- 0012), then reload /admin.

-- ============================================================================
-- 1. post_reason — reproduced from schema.sql (10 params), PLUS the
-- collapse audit insert. Signatures unchanged, so CREATE OR REPLACE
-- suffices (no DROP needed).
-- ============================================================================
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
  v_lname text; v_slug text;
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
  -- Audit trail (migration 0013): a collapsed post is logged exactly
  -- once here — for both AI and client-screen collapses. The moderate
  -- function deliberately does NOT log collapses, so there is no
  -- duplicate row. Guarded on the admin_activity table (migration
  -- 0012): if it is not there yet, the post still goes through.
  if v_collapsed and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_activity') then
    select name_en, slug into v_lname, v_slug from leaders where id = v_leader;
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('reason_collapsed', 'auto',
            'Post collapsed (' || coalesce(p_collapse_label, 'collapsed') || ') on ' || coalesce(v_lname, v_slug, 'unknown'),
            'leader', v_slug);
  end if;
  return jsonb_build_object('id', v_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label);
end;
$$;

-- ============================================================================
-- 2. edit_reason — reproduced from schema.sql (7 params), PLUS the
-- collapse-change audit insert (only when the collapsed state or the
-- label actually changes).
-- ============================================================================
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
  v_lname text; v_slug text; v_old text; v_new text;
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
  -- Audit trail (migration 0013): log only when the edit changes the
  -- collapsed state or the label (an edit that keeps the same state
  -- writes nothing). Guarded on admin_activity (migration 0012).
  if (v_row.collapsed is distinct from v_collapsed or v_row.collapse_label is distinct from p_collapse_label)
     and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_activity') then
    select name_en, slug into v_lname, v_slug from leaders where id = v_row.leader_id;
    v_old := case when v_row.collapsed then coalesce(v_row.collapse_label, 'collapsed') else 'not collapsed' end;
    v_new := case when v_collapsed then coalesce(p_collapse_label, 'collapsed') else 'not collapsed' end;
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('reason_collapse_changed', 'auto',
            'Post collapse changed on ' || coalesce(v_lname, v_slug, 'unknown') || ': ' || v_old || ' → ' || v_new,
            'leader', v_slug);
  end if;
  return jsonb_build_object('id', p_reason_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label, 'edited_at', now());
end;
$$;

-- ============================================================================
-- 3. record_violation — reproduced from migration 0008, PLUS the ban
-- audit insert. Only a ban is logged (this RPC is callable by anon —
-- logging every violation would spam the feed).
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
  -- Audit trail (migration 0013): log only the ban, never the
  -- individual violation. Guarded on admin_activity (migration 0012).
  if v_muted and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_activity') then
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('device_banned', 'auto',
            'Device banned after 3 violations (total ' || v_count || ')',
            'device', null);
  end if;
  return jsonb_build_object('count', v_count, 'muted', v_muted);
end;
$$;

-- ============================================================================
-- 4. hide_reason — reproduced from migration 0006, PLUS the 3-strike
-- auto-ban logic (same count+ban as record_violation, applied to the
-- AUTHOR) and the audit inserts (hide + ban when one triggers).
-- The >= 3 'wrong_stance' reports guard is unchanged.
-- ============================================================================
create or replace function public.hide_reason(p_reason_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count int; v_account uuid; v_device text;
  v_vcount int; v_banned boolean := false; v_lname text; v_slug text;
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
  -- 3-strike auto-ban for the AUTHOR (migration 0013 — this was the
  -- gap: hide_reason recorded the violation but never applied the ban,
  -- so an author reaching 3 strikes through wrong-stance hides was
  -- never auto-banned). Same count+ban as record_violation: count the
  -- author's violations across both their account and device rows.
  -- A null device (logged-in author) skips the device insert; a null
  -- account (anonymous author) skips the revoke. v_banned is true
  -- only when THIS call changed the ban state.
  select count(*) into v_vcount from violations
  where (v_account is not null and account_id = v_account)
     or (v_device is not null and device_hash = v_device);
  if v_vcount >= 3 then
    if v_device is not null and not exists (select 1 from banned_devices where device_hash = v_device) then
      insert into banned_devices (device_hash, reason)
      values (v_device, '3 violations');
      v_banned := true;
    end if;
    if v_account is not null then
      update accounts set revoked = true where id = v_account and revoked = false;
      if found then v_banned := true; end if;
    end if;
  end if;
  -- Audit trail (migration 0013): the hide itself, plus the ban when
  -- one triggered. Guarded on admin_activity (migration 0012).
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_activity') then
    select l.name_en, l.slug into v_lname, v_slug from reasons re left join leaders l on l.id = re.leader_id where re.id = p_reason_id;
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('reason_hidden', 'auto',
            'Post hidden after 3 wrong-stance reports on ' || coalesce(v_lname, v_slug, 'unknown'),
            'leader', v_slug);
    if v_banned then
      insert into admin_activity (kind, actor, summary, target_type, target_slug)
      values ('device_banned', 'auto',
              'Device banned after 3 violations (total ' || v_vcount || ')',
              'device', null);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================================
-- 5. set_reason_collapsed — NEW owner-only RPC: overturn an AI
-- collapse (or collapse a post manually). Un-collapsing clears the
-- label; collapsing keeps the existing label (null stays null — the
-- primary use is un-collapse). Logs an admin_activity row
-- (kind 'reason_collapse_changed', actor 'owner').
-- ============================================================================
create or replace function public.set_reason_collapsed(p_reason_id uuid, p_collapsed boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_row reasons%rowtype; v_slug text; v_lname text; v_label text;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can change post collapse.');
  end if;
  select * into v_row from reasons where id = p_reason_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  select slug, name_en into v_slug, v_lname from leaders where id = v_row.leader_id;
  if p_collapsed then
    v_label := v_row.collapse_label;
    update reasons set collapsed = true where id = p_reason_id;
  else
    v_label := null;
    update reasons set collapsed = false, collapse_label = null where id = p_reason_id;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_activity') then
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('reason_collapse_changed', 'owner',
            'Owner ' || case when p_collapsed then 'collapsed' else 'un-collapsed' end || ' a post on ' || coalesce(v_lname, v_slug, 'unknown'),
            'leader', v_slug);
  end if;
  return jsonb_build_object('ok', true, 'collapsed', p_collapsed, 'collapse_label', v_label);
end;
$$;

grant execute on function public.set_reason_collapsed(uuid, boolean) to authenticated;

-- ============================================================================
-- 6. list_collapsed_reasons — NEW owner-only RPC: the newest 50
-- non-hidden reasons with collapsed = true, for the /admin Reviews
-- queue (id, leader slug/name, stance, text excerpt, collapse_label,
-- created_at).
-- ============================================================================
create or replace function public.list_collapsed_reasons()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can list collapsed reasons.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select re.id, l.slug as leader_slug, l.name_en as leader_name_en,
              re.stance, left(re.text, 280) as text,
              re.collapse_label, re.created_at
       from reasons re
       left join leaders l on l.id = re.leader_id
       where re.collapsed = true and not coalesce(re.hidden, false)
       order by re.created_at desc
       limit 50
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_collapsed_reasons() to authenticated;

-- Grants: the re-created RPCs keep their existing grants (post_reason
-- and edit_reason anon+authenticated, record_violation and hide_reason
-- anon+authenticated). Re-issuing them here keeps the migration
-- self-contained if schema.sql was never fully run.
grant execute on function public.post_reason(text, text, text, text, text, text, text, uuid, text, text[]) to anon, authenticated;
grant execute on function public.edit_reason(uuid, text, text, text, text, text, text[]) to anon, authenticated;
grant execute on function public.record_violation(text, text) to anon, authenticated;
grant execute on function public.hide_reason(uuid) to anon, authenticated;
