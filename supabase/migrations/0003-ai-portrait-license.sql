-- Opinion Wall — allow AI-generated portraits in portrait suggestions.
-- Li, 2026-12-06: an AI-generated portrait avoids copyright problems for
-- figures with no Wikipedia page / no free portrait, BUT the owner must
-- verify it resembles the real person and is not deliberately uglified
-- before approving. The 'AI-generated' license value marks the suggestion
-- as AI-made so the owner can tell it apart at review time.
-- The file itself must still be on Wikimedia Commons (the creator uploads
-- their AI portrait there as their own work, then suggests the file name);
-- local upload is still never allowed.
-- Run in the Supabase SQL Editor BEFORE pushing the frontend that uses it.
-- Idempotent: safe to run twice.

-- Contributor display (Li, 2026-12-06): an approved AI portrait shows the
-- contributor's username on the leader page, so the approving step stores
-- the suggester's display name on the leaders row.
alter table leaders add column if not exists photo_contributor text;

alter table portrait_suggestions drop constraint if exists portrait_suggestions_license_check;
alter table portrait_suggestions add constraint portrait_suggestions_license_check
  check (license in ('Public domain','CC0','CC BY','CC BY-SA','AI-generated'));

create or replace function public.suggest_portrait(
  p_leader_slug text, p_photo_file text, p_license text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_leader uuid; v_uid uuid; v_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then return jsonb_build_object('error', 'Please log in to suggest a portrait.'); end if;
  if p_license not in ('Public domain','CC0','CC BY','CC BY-SA','AI-generated') then
    return jsonb_build_object('error', 'Portraits must be public domain, CC0, CC BY, CC BY-SA or AI-generated.');
  end if;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then return jsonb_build_object('error', 'Leader not found.'); end if;
  insert into portrait_suggestions (leader_id, suggested_by, photo_file, license)
  values (v_leader, v_uid, trim(p_photo_file), p_license)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- approve_portrait: unchanged except the award note and the contributor.
-- The owner MUST verify an 'AI-generated' suggestion before approving:
-- the portrait has to resemble the real person and must not deliberately
-- uglify them. On approval the contributor's display name is stored on
-- leaders.photo_contributor so the leader page can credit them.
create or replace function public.approve_portrait(p_suggestion_id uuid, p_approve boolean)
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
  set status = case when p_approve then 'approved' else 'rejected' end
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
