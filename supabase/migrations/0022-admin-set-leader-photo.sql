-- Opinion Wall — owner-only leader portrait replace (Li, 2026-12-09).
-- The owner replaces a leader's portrait directly from the /admin
-- Portraits tab, without going through the suggestion/approval queue.
-- Needed because the detail page hides the "Suggest a better portrait"
-- button once a portrait exists, so a non-compliant portrait (e.g.
-- Liang Huiling's side-profile photo, which fails the front-facing
-- portrait rule) could not be replaced at all through the UI.
-- Run in the Supabase SQL Editor BEFORE pushing the frontend that
-- uses it. Idempotent: safe to run twice.
--
-- The photo file itself is uploaded to the "portraits" bucket by the
-- frontend (same 1200x1600 JPEG validation as /upload-portrait); this
-- RPC only swaps the leaders.photo_url / photo_license pointers, so
-- the new portrait shows immediately on the homepage and detail page.
-- The old file stays in Storage (not deleted) — it simply stops being
-- the displayed portrait.
-- Note: leaders that are ALSO in the static roster (src/data/
-- leaders.ts) get their photos from scripts/photos-cache.json at
-- build time; a DB photo_url override wins at runtime, but a future
-- seed re-run does NOT clear photo_url, so the replacement persists.
-- (Unlike role/name edits, which the seed overwrites for static
-- leaders.) The /admin UI still warns for static-roster leaders.

create or replace function public.admin_set_leader_photo(
  p_slug text,
  p_photo_url text,
  p_photo_license text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_row leaders%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can replace leader portraits.');
  end if;
  if p_photo_url is null or btrim(p_photo_url) = '' then
    return jsonb_build_object('error', 'Photo URL is required.');
  end if;
  select * into v_row from leaders where slug = p_slug;
  if v_row.slug is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  if v_row.photo_url = p_photo_url then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;
  update leaders
  set photo_url = p_photo_url, photo_license = p_photo_license
  where slug = p_slug;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_photo_updated', 'owner',
          'Portrait for ' || v_row.name_en || ' (' || p_slug || ') replaced: ' || coalesce(v_row.photo_url, '(none)') || ' -> ' || p_photo_url,
          'leader', p_slug);
  return jsonb_build_object('ok', true, 'changed', true);
end;
$$;

grant execute on function public.admin_set_leader_photo(text, text, text) to authenticated;
