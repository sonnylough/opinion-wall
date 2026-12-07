-- Opinion Wall — migration 0006: Trojan Horse / stance-mismatch enforcement
-- (Li, 2026-12-06). Run in the Supabase SQL Editor AFTER 0003, 0004, 0005,
-- BEFORE pushing the frontend that uses it.
--
-- 1) reasons.hidden — a post hidden by the Wrong Stance re-review (3
--    'wrong_stance' reports + AI confirms a mismatch). Hidden posts are
--    excluded from the wall lists client-side (loadLeaderData / loadMyPosts
--    filter them out); the row is kept for owner review, not deleted.
-- 2) record_violation — 2 consecutive stance mismatches on one device =
--    1 'mismatch' violation. Inserts a row for the CALLER's own account
--    (when logged in) or device (anonymous) and returns that
--    account/device's total violation count. Automatic muting at 3 strikes
--    (banned_devices) is NOT implemented here — the owner reviews the
--    violations table; banning is a follow-up.
-- 3) wrong_stance_count — how many 'wrong_stance' reports a reason has.
-- 4) hide_reason — hides a reason after the re-review AND records 1
--    'wrong_stance' violation against the reason's AUTHOR (not the
--    caller — the caller is just the device that submitted the 3rd
--    report). Server-side guard: refuses unless the reason has >= 3
--    'wrong_stance' reports, so the function cannot be abused to hide
--    arbitrary posts.

alter table reasons add column if not exists hidden boolean not null default false;

create or replace function public.record_violation(p_kind text, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_count int;
begin
  v_uid := auth.uid();
  insert into violations (account_id, device_hash, kind)
  values (v_uid, case when v_uid is null then p_device_hash else null end, p_kind);
  select count(*) into v_count from violations
  where (v_uid is not null and account_id = v_uid)
     or (v_uid is null and device_hash = p_device_hash);
  return jsonb_build_object('count', v_count);
end;
$$;

create or replace function public.wrong_stance_count(p_reason_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  select count(*) into v_count from reports
  where reason_id = p_reason_id and reason = 'wrong_stance';
  return jsonb_build_object('count', v_count);
end;
$$;

create or replace function public.hide_reason(p_reason_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count int; v_account uuid; v_device text;
begin
  select count(*) into v_count from reports
  where reason_id = p_reason_id and reason = 'wrong_stance';
  if v_count < 3 then
    return jsonb_build_object('error', 'Not enough wrong-stance reports to hide this reason.');
  end if;
  update reasons set hidden = true where id = p_reason_id
  returning account_id, device_hash into v_account, v_device;
  if not found then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  insert into violations (account_id, device_hash, kind)
  values (v_account, v_device, 'wrong_stance');
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.record_violation(text, text) to anon, authenticated;
grant execute on function public.wrong_stance_count(uuid) to anon, authenticated;
grant execute on function public.hide_reason(uuid) to anon, authenticated;
