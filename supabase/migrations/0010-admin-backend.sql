-- Opinion Wall — owner admin backend (Li, 2026-12-07).
-- The site owner gets an in-site admin page (/admin) for manual review:
-- portrait suggestions AND figure nominations, each with Approve /
-- Reject plus a rejection reason (review_note).
--
-- What this migration does:
--  1. portrait_suggestions gains review_note (figure_nominations
--     already had one, and review_nomination already stores it).
--  2. approve_portrait is replaced by a 3-arg version
--     (p_suggestion_id, p_approve, p_note default null) that stores
--     the reason. The old 2-arg overload is dropped first, so there
--     is exactly one approve_portrait.
--  3. list_figure_nominations(p_status) — owner-only list RPC for
--     the nominations tab (RLS blocks direct client SELECTs, same
--     reason as list_portrait_suggestions in migration 0009).
--  4. list_portrait_suggestions is re-created here (same body as
--     0009, plus review_note in the output), so running ONLY this
--     migration is enough for the whole /admin page. Safe to run
--     after 0009 as well — CREATE OR REPLACE is idempotent.
--
-- Run in the Supabase SQL Editor, then reload /admin.

alter table portrait_suggestions add column if not exists review_note text;

-- 2. approve_portrait with a rejection reason.
drop function if exists public.approve_portrait(uuid, boolean);

create or replace function public.approve_portrait(
  p_suggestion_id uuid, p_approve boolean, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_row portrait_suggestions; v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review portraits.');
  end if;
  select * into v_row from portrait_suggestions where id = p_suggestion_id and status = 'pending';
  if v_row is null then return jsonb_build_object('error', 'Suggestion not found or already reviewed.'); end if;
  update portrait_suggestions
  set status = case when p_approve then 'approved' else 'rejected' end,
      review_note = p_note
  where id = p_suggestion_id;
  if p_approve then
    select display_name into v_name from accounts where id = v_row.suggested_by;
    update leaders set photo_url = v_row.photo_file, photo_license = v_row.license, photo_contributor = v_name
    where id = v_row.leader_id;
    perform award_points(v_row.suggested_by, 'portrait', 10, null, 'Portrait approved (PD/CC0/CC BY/AI-generated)');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.approve_portrait(uuid, boolean, text) to authenticated;

-- 3. Owner-only nominations list.
-- Returns a JSONB array, newest first:
--   [{ id, name, wiki_url, wikidata_id, status, review_note,
--      created_at, submitter_name }]
-- p_status must be 'pending', 'approved' or 'rejected'.

create or replace function public.list_figure_nominations(p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review nominations.');
  end if;
  if p_status not in ('pending', 'approved', 'rejected') then
    return jsonb_build_object('error', 'status must be pending, approved or rejected.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select n.id, n.name, n.wiki_url, n.wikidata_id, n.status,
              n.review_note, n.created_at,
              a.display_name as submitter_name
       from figure_nominations n
       left join accounts a on a.id = n.submitter
       where n.status = p_status
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_figure_nominations(text) to authenticated;

-- 4. Portrait list, same as migration 0009 plus review_note.
-- (Re-created here so this migration alone enables /admin.)

create or replace function public.list_portrait_suggestions(p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review portraits.');
  end if;
  if p_status not in ('pending', 'approved', 'rejected') then
    return jsonb_build_object('error', 'status must be pending, approved or rejected.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select s.id, l.slug as leader_slug, l.name_en as leader_name_en,
              s.photo_file, s.license, s.status, s.review_note, s.created_at,
              a.display_name as suggested_by_name
       from portrait_suggestions s
       join leaders l on l.id = s.leader_id
       left join accounts a on a.id = s.suggested_by
       where s.status = p_status
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_portrait_suggestions(text) to authenticated;
