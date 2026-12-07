-- Opinion Wall — owner portrait review list (Li, 2026-12-07).
-- The owner needs a review permission in the site itself: approve or
-- reject portrait suggestions without SQL. Direct client SELECTs on
-- portrait_suggestions are blocked by RLS ("self read" only, so the
-- owner cannot list other users' pending suggestions), so the list goes
-- through this SECURITY DEFINER RPC, owner-only like approve_portrait.
-- Run in the Supabase SQL Editor BEFORE using /review-portraits.
-- Idempotent: safe to run twice.
--
-- Returns a JSONB array, newest first:
--   [{ id, leader_slug, leader_name_en, photo_file, license, status,
--      created_at, suggested_by_name }]
-- p_status must be 'pending', 'approved' or 'rejected'.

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
              s.photo_file, s.license, s.status, s.created_at,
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
