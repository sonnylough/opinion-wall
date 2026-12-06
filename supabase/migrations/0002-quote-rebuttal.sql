-- Opinion Wall — Quote-Rebuttal migration (2026-12-06).
-- Run this ONCE in Supabase SQL Editor (project: opinion-wall), BEFORE
-- pushing the new frontend code. Safe to re-run.
-- What it does:
--   1. Adds reasons.rebutting_id (the reason a post directly rebuts).
--   2. Replaces post_reason with an 8-param version that accepts and
--      validates p_rebutting_id (target must exist, same leader, opposite
--      stance) and stores it. The old 7-param version is dropped first
--      because CREATE OR REPLACE cannot change a parameter list.

alter table reasons
  add column if not exists rebutting_id uuid references reasons(id) on delete set null;

drop function if exists public.post_reason(text, text, text, text, text, text, text);
create or replace function public.post_reason(
  p_leader_slug text, p_stance text, p_text text, p_original_lang text,
  p_source_url text, p_ad_token text, p_device_hash text,
  p_rebutting_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_leader uuid; v_uid uuid; v_limit int := 280; v_tier text; v_pro timestamptz;
  v_id uuid; v_needs_source boolean := false;
  v_target_stance text;
begin
  if p_stance not in ('positive','negative') then
    return jsonb_build_object('error', 'Invalid stance.');
  end if;
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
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
  -- B-level evidence flag is set by the client screen (see lib/moderation):
  -- a source URL present means the accusation ships with its source.
  insert into reasons (leader_id, account_id, device_hash, stance, text, original_lang, source_url, status, rebutting_id)
  values (v_leader, v_uid, case when v_uid is null then p_device_hash else null end,
          p_stance, trim(p_text), p_original_lang, nullif(trim(coalesce(p_source_url,'')),''), 'published', p_rebutting_id)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'needs_source', v_needs_source);
end;
$$;

grant execute on function public.post_reason(text, text, text, text, text, text, text, uuid) to anon, authenticated;
