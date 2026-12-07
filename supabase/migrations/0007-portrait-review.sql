-- Opinion Wall — portrait AI pre-review + revoke (Li, 2026-12-06 18:50).
-- The photorealistic AI-portrait rule is REVERSED: AI portraits must now
-- be a faithful likeness in a clearly illustrated / artistic portrait
-- style — never a photorealistic fake photo (deepfake / election-law
-- risk), never a cartoon or caricature, no fake news scenes, and
-- text-to-image only (never redraw a copyrighted news photograph).
-- Run in the Supabase SQL Editor BEFORE pushing the frontend that uses
-- it. Idempotent: safe to run twice.
--
-- review-portrait (Edge Function, supabase/functions/review-portrait):
-- the OWNER's client calls it before approve_portrait and only proceeds
-- when it passes. It is NOT called from SQL — the AI call happens
-- client-side. Deploy it with:
--   supabase secrets set OPENAI_API_KEY=<key>
--   supabase functions deploy review-portrait
--
-- revoke_portrait (below, owner-only): removes an approved portrait
-- from a leader and claws back the +10 portrait points from the
-- contributor (never below 0). The suggestion row stays 'approved' —
-- the status check only allows pending/approved/rejected, so there is
-- no 'revoked' status. If the leader has no photo, it errors (this
-- also prevents a double-deduction).

create or replace function public.revoke_portrait(p_leader_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_leader uuid; v_photo text; v_suggester uuid; v_points int; v_deduct int;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can revoke portraits.');
  end if;
  select id, photo_url into v_leader, v_photo from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  if v_photo is null then return jsonb_build_object('error', 'This leader has no portrait to revoke.'); end if;
  -- Find the contributor: the most recent approved suggestion whose
  -- file is the leader's current photo. No matching suggestion (e.g. a
  -- seeded photo) means no points were ever awarded, so nothing to
  -- deduct. A deleted account leaves suggested_by null — also nothing
  -- to deduct.
  select suggested_by into v_suggester from portrait_suggestions
  where leader_id = v_leader and photo_file = v_photo and status = 'approved'
  order by created_at desc limit 1;
  update leaders set photo_url = null, photo_license = null, photo_contributor = null
  where id = v_leader;
  if v_suggester is not null then
    select points into v_points from accounts where id = v_suggester;
    v_deduct := least(10, coalesce(v_points, 0));
    if v_deduct > 0 then
      perform award_points(v_suggester, 'portrait_revoke', -v_deduct, null, 'Portrait revoked: ' || p_leader_slug);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.revoke_portrait(text) to authenticated;
