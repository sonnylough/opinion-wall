-- Opinion Wall — owner-only leader Chinese-name edit (Li, 2026-12-09).
-- The owner edits a leader's Chinese name from the /admin Nominations
-- tab, without SQL. Used when a Wikidata-derived Chinese name is wrong
-- or missing — e.g. a name that came in as a pinyin guess or a
-- Traditional form that does not match mainland usage.
-- Run in the Supabase SQL Editor BEFORE pushing the frontend that
-- uses it. Idempotent: safe to run twice.
--
-- Name transliterations are cached by leader slug (translations table,
-- target_type 'name'), so the RPC clears them for the slug — the new
-- name re-transliterates on demand instead of serving the old text.
-- Note: leaders that are ALSO in the static roster (src/data/
-- leaders.ts) get their names overwritten by the next seed re-run;
-- DB-only leaders (admin_added) keep the edit permanently. The
-- /admin UI warns about this for static-roster leaders. (The client
-- merge in src/lib/store.tsx lets the DB name_zh win over the static
-- nameZh, so the edit shows live until a seed re-run.)

create or replace function public.admin_set_leader_name(
  p_slug text,
  p_name_zh text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_row leaders%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can edit leader names.');
  end if;
  if p_name_zh is null or btrim(p_name_zh) = '' then
    return jsonb_build_object('error', 'Chinese name is required.');
  end if;
  select * into v_row from leaders where slug = p_slug;
  if v_row.slug is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  if v_row.name_zh = p_name_zh then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;
  update leaders
  set name_zh = p_name_zh
  where slug = p_slug;
  delete from translations where target_type = 'name' and target_id = p_slug;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_name_updated', 'owner',
          'Chinese name for ' || v_row.name_en || ' (' || p_slug || '): ' || coalesce(v_row.name_zh, '') || ' -> ' || p_name_zh,
          'leader', p_slug);
  return jsonb_build_object('ok', true, 'changed', true);
end;
$$;

grant execute on function public.admin_set_leader_name(text, text) to authenticated;
