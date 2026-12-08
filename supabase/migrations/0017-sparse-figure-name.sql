-- Migration 0017 — sparse-figure English name for approve-and-add
-- (Li, 2026-12-07 — Dalian mayor Yao Huaming, Q141442663).
--
-- Problem: approve_nomination_and_add (0012) passed the nomination's
-- stored name (v_nom.name) to add_leader as the English name. For a
-- figure with no English label on Wikidata the stored name is Chinese
-- ("姚华明"), so the leader row got a Chinese name_en and slugify()
-- produced the slug "figure" — wrong, and colliding.
--
-- Fix: the RPC now takes p_name_en, supplied by the owner in /admin
-- (the owner types what he knows, e.g. "Yao Huaming"; the system
-- never invents an English name). The old 9-argument version is
-- dropped so only the new signature exists.
--
-- Run in the Supabase SQL Editor, then reload /admin. Until this
-- runs, the /admin Approve button reports the 0017 migration message
-- instead of failing silently.
drop function if exists public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text);

create or replace function public.approve_nomination_and_add(
  p_nomination_id uuid, p_slug text, p_name_en text, p_name_zh text,
  p_country_code text, p_country_en text, p_country_zh text,
  p_continent text, p_role_en text, p_role_zh text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_nom figure_nominations; v_add jsonb; v_rev jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can approve nominations.');
  end if;
  select * into v_nom from figure_nominations where id = p_nomination_id;
  if v_nom is null then
    return jsonb_build_object('error', 'Nomination not found.');
  end if;
  if v_nom.status <> 'pending' then
    return jsonb_build_object('error', 'Nomination not found or already reviewed.');
  end if;
  select add_leader(
    p_slug, p_name_en, p_name_zh,
    p_country_code, p_country_en, p_country_zh,
    p_continent, p_role_en, p_role_zh,
    v_nom.wikidata_id
  ) into v_add;
  if v_add ->> 'error' is not null then
    raise exception '%', v_add ->> 'error';
  end if;
  select review_nomination(p_nomination_id, true, null) into v_rev;
  if v_rev ->> 'error' is not null then
    raise exception '%', v_rev ->> 'error';
  end if;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('nomination_approved', 'owner', 'Nomination approved and added: ' || trim(p_name_en) || ' (' || p_slug || ')', 'nomination', p_slug);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;

grant execute on function public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text, text) to authenticated;
