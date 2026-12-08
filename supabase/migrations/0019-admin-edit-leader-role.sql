-- Opinion Wall — owner-only leader role edit (Li, 2026-12-08).
-- The owner edits a leader's title/role (English + Chinese) from the
-- /admin Nominations tab, without SQL. Used when a Wikidata-derived
-- role is wrong — e.g. Huang Kunming came in as "member of the
-- Politburo of the Chinese Communist Party" instead of "Party
-- Secretary of Guangdong", because the intake takes the first P39
-- position and his Politburo membership is listed first.
-- Run in the Supabase SQL Editor BEFORE pushing the frontend that
-- uses it. Idempotent: safe to run twice.
--
-- Role translations are cached by leader slug (translations table,
-- target_type 'role'), so the RPC clears them for the slug — the new
-- role re-translates on demand instead of serving the old text.
-- Note: leaders that are ALSO in the static roster (src/data/
-- leaders.ts) get their roles overwritten by the next seed re-run;
-- DB-only leaders (admin_added) keep the edit permanently. The
-- /admin UI warns about this for static-roster leaders.

create or replace function public.admin_set_leader_role(
  p_slug text,
  p_role_en text,
  p_role_zh text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_row leaders%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can edit leader roles.');
  end if;
  if p_role_en is null or btrim(p_role_en) = '' then
    return jsonb_build_object('error', 'English role is required.');
  end if;
  if p_role_zh is null or btrim(p_role_zh) = '' then
    return jsonb_build_object('error', 'Chinese role is required.');
  end if;
  select * into v_row from leaders where slug = p_slug;
  if v_row.slug is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  if v_row.role_en = p_role_en and v_row.role_zh = p_role_zh then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;
  update leaders
  set role_en = p_role_en, role_zh = p_role_zh
  where slug = p_slug;
  delete from translations where target_type = 'role' and target_id = p_slug;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_role_updated', 'owner',
          'Role for ' || v_row.name_en || ' (' || p_slug || '): ' || v_row.role_en || ' -> ' || p_role_en,
          'leader', p_slug);
  return jsonb_build_object('ok', true, 'changed', true);
end;
$$;

grant execute on function public.admin_set_leader_role(text, text, text) to authenticated;
