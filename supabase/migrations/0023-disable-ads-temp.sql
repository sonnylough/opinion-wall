-- Migration 0023 — TEMPORARILY disable the 15-second ad gate (Li, 2026-12-09).
-- Cold-start: anonymous users post directly without watching an ad, so
-- the promotion traffic can convert to votes/posts without friction.
-- This redefines post_reason with the ad-token checks removed; every
-- other rule is unchanged (one post per device per leader, ban checks,
-- char limits, collapse labels, dimensions, rebuttal validation).
-- p_ad_token is kept in the signature (ignored) so the client call
-- does not break — the client passes null while ads are disabled.
-- TO RE-ENABLE: run supabase/migrations/0024-enable-ads.sql (restores
-- the ad-token checks) and set ADS_DISABLED = false in
-- src/lib/supabase.ts, then push.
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
    -- TEMPORARY (0023, Li 2026-12-09): ad-token checks removed while
    -- ads are disabled. p_ad_token is ignored. Restore with 0024.
    if exists (select 1 from reasons where leader_id = v_leader and device_hash = p_device_hash and account_id is null) then
      return jsonb_build_object('error', 'This device has already posted on this leader. One post per device per leader.');
    end if;
  end if;
  insert into reasons (leader_id, account_id, device_hash, stance, text, original_lang, source_url, status, rebutting_id, collapsed, collapse_label, dimensions)
  values (v_leader, v_uid, case when v_uid is null then p_device_hash else null end,
          p_stance, trim(p_text), p_original_lang, nullif(trim(coalesce(p_source_url,'')),''), 'published', p_rebutting_id, v_collapsed, p_collapse_label, v_dimensions)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label);
end;
$$;
