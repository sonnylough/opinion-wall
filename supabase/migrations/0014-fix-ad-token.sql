-- 0014: Fix issue_ad_token — it could never issue a token.
--
-- Root cause found 2026-12-07 by calling the live RPCs directly:
-- start_ad_watch works (returns a watch id), but issue_ad_token fails
-- on EVERY call with:
--   function gen_random_bytes(integer) does not exist (code 42883)
-- pgcrypto is not visible on the function's search_path (public) in the
-- live DB, so the token was never generated and anonymous posting was
-- completely blocked from day one. The client-side retry fix could not
-- help: the server errored, it did not return null for "too early".
--
-- Fix: generate the token from gen_random_uuid(), a PG13+ built-in that
-- is always available (proved live: start_ad_watch's PK default uses it
-- and returns ids fine). No pgcrypto needed. Same contract otherwise:
-- 15s server-side wait, 2-minute TTL, single-use (consumed by
-- post_reason), 'ad_' prefix kept.
-- Run this file in the Supabase SQL Editor, then re-test anonymous
-- posting (watch the 15s ad → Post should succeed).

create or replace function public.issue_ad_token(p_watch_id uuid, p_device_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare v_started timestamptz; v_token text;
begin
  select started_at into v_started from ad_watch_sessions
  where id = p_watch_id and device_hash = p_device_hash;
  if v_started is null then return null; end if;
  if now() - v_started < interval '15 seconds' then return null; end if;
  v_token := 'ad_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into ad_tokens (watch_id, device_hash, token, expires_at)
  values (p_watch_id, p_device_hash, v_token, now() + interval '2 minutes');
  return v_token;
end;
$$;
