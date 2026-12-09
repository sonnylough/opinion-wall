-- Migration 0021 — import a leader's Wikimedia Commons photo (P18)
-- (Li, 2026-12-09).
--
-- Problem: leaders imported from the site (admin Add Figure,
-- nomination Approve, auto-review) were created with photo_url NULL,
-- so they showed no photo — even when Wikidata had a freely licensed
-- P18 image on Commons. That is why none of Li's imported figures
-- had a picture, although several do have one (Steve Chan, John N.
-- Kennedy, Liang Huiling, Susan Zhuang). The import never fetched P18.
--
-- Fix: add_leader and approve_nomination_and_add take an optional
-- photo (Commons filename) + license, stored in photo_url /
-- photo_license instead of NULL. The photo params default to NULL,
-- so older 10-argument calls keep working. The display code already
-- renders a bare Commons filename via Special:FilePath (and a DB
-- photo wins over the static seed photo for any license), so no
-- display change is needed.
--
-- Run in the Supabase SQL Editor, then reload /admin. Until this
-- runs, the /admin add / approve calls report the 0021 migration
-- message instead of failing silently.

-- add_leader: same 10 params as migration 0012, plus optional photo.
drop function if exists public.add_leader(text, text, text, text, text, text, text, text, text, text);
drop function if exists public.add_leader(text, text, text, text, text, text, text, text, text, text, text, text);

create or replace function public.add_leader(
  p_slug text, p_name_en text, p_name_zh text,
  p_country_code text, p_country_en text, p_country_zh text,
  p_continent text, p_role_en text, p_role_zh text,
  p_wikidata_id text,
  p_photo_url text default null,
  p_photo_license text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can add leaders.');
  end if;
  if coalesce(trim(p_slug), '') = '' or coalesce(trim(p_name_en), '') = '' then
    return jsonb_build_object('error', 'A slug and an English name are required.');
  end if;
  if coalesce(trim(p_country_code), '') = '' or coalesce(trim(p_country_en), '') = ''
     or coalesce(trim(p_continent), '') = '' or coalesce(trim(p_role_en), '') = '' then
    return jsonb_build_object('error', 'Country and role are required.');
  end if;
  if p_slug !~ '^[a-z0-9-]+$' then
    return jsonb_build_object('error', 'Slug must be lowercase letters, numbers and hyphens only.');
  end if;
  if exists (select 1 from leaders where slug = p_slug)
     or (p_wikidata_id is not null and exists (select 1 from leaders where wikidata_id = p_wikidata_id)) then
    return jsonb_build_object('error', 'Already in the directory.');
  end if;
  insert into leaders (
    slug, wikidata_id, name_en, name_zh,
    country_code, country_en, country_zh, continent,
    role_en, role_zh, photo_url, photo_license, org, admin_added
  ) values (
    p_slug, nullif(trim(p_wikidata_id), ''), trim(p_name_en), nullif(trim(coalesce(p_name_zh, '')), ''),
    trim(p_country_code), trim(p_country_en), nullif(trim(coalesce(p_country_zh, '')), ''),
    trim(p_continent), trim(p_role_en), nullif(trim(coalesce(p_role_zh, '')), ''),
    nullif(trim(coalesce(p_photo_url, '')), ''), nullif(trim(coalesce(p_photo_license, '')), ''),
    p_continent in ('Global', 'Regional'),
    true
  );
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_added', 'owner', 'Added to the directory: ' || trim(p_name_en) || ' (' || p_slug || ')', 'leader', p_slug);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;

grant execute on function public.add_leader(text, text, text, text, text, text, text, text, text, text, text, text) to authenticated;

-- approve_nomination_and_add: same params as migration 0017, plus
-- optional photo, passed through to add_leader.
drop function if exists public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text);
drop function if exists public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text, text, text);

create or replace function public.approve_nomination_and_add(
  p_nomination_id uuid, p_slug text, p_name_en text, p_name_zh text,
  p_country_code text, p_country_en text, p_country_zh text,
  p_continent text, p_role_en text, p_role_zh text,
  p_photo_url text default null,
  p_photo_license text default null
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
    v_nom.wikidata_id,
    p_photo_url, p_photo_license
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

grant execute on function public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text, text, text, text) to authenticated;
