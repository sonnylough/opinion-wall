-- Opinion Wall — owner-only underlight (negative portrait) upload (Li, 2026-12-07).
-- The owner uploads a leader's bottom-lit "negative" portrait from /admin
-- (Underlight tab); the client cross-fades to it as the share goes
-- negative, exactly like the static underlight pairs (Warren, Sanders,
-- Omar). Run in the Supabase SQL Editor BEFORE pushing the frontend
-- that uses it. Idempotent: safe to run twice.
--
-- leaders.underlight_url: public URL of the underlight JPEG in the
-- "portraits" bucket (path underlight/<slug>/...). NULL = no underlight
-- photo (the CSS cyan underlight is used instead). The normal portrait
-- is untouched; the underlight must be the same 1200x1600 crop as the
-- normal portrait, otherwise the cross-fade will not align.
-- set_underlight (below, owner-only): set or clear a leader's
-- underlight URL. No AI review — the owner uploads it himself, and only
-- the owner can call it (the /admin page itself is owner-gated too).

alter table leaders add column if not exists underlight_url text;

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

grant execute on function public.set_underlight(text, text) to authenticated;
