-- Opinion Wall — real admin review platform (Li, 2026-12-07).
-- /admin grows from two review queues into a full platform:
--   * the queue tabs keep working (migration 0010 RPCs unchanged),
--   * Reports: community reports on posts, grouped per post, with
--     Hide post / Dismiss actions,
--   * Bans: banned devices + revoked accounts, with Unban actions.
--
-- What this migration adds (all owner-only, SECURITY DEFINER, same
-- pattern as migration 0010):
--  1. list_reports() — one row per reported reason (reason_id NOT
--     NULL), grouped: post text, stance, leader, author, report
--     count, distinct report reasons, latest report. Already-hidden
--     reasons are excluded (they are already handled). Ordered by
--     report count desc, then latest report desc.
--  2. resolve_report(p_reason_id, p_action) — 'hide' or 'dismiss'.
--     'hide' sets reasons.hidden = true and records ONE 'B'
--     violation against the post's AUTHOR (inserted directly with
--     the author's account/device — record_violation must NOT be
--     used here, it attributes the violation to the CALLER), then
--     applies the same 3-strike auto-ban rule (banned_devices +
--     accounts.revoked). 'dismiss' only clears the reports. Both
--     actions delete the report rows for that reason.
--     NOTE: hide_reason is NOT reused here — it is wrong-stance-only
--     (requires >= 3 'wrong_stance' reports).
--  3. list_banned_devices() — banned_devices, newest first.
--  4. list_revoked_accounts() — accounts with revoked = true.
-- Unban uses the existing unban_device / unban_account RPCs.
--
-- Run in the Supabase SQL Editor, then reload /admin.

-- 1. Community reports, grouped per reported post.
create or replace function public.list_reports()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can review reports.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.report_count desc, t.latest desc)
     from (
       select rp.reason_id,
              max(re.text) as post_text,
              max(re.stance) as stance,
              max(l.slug) as leader_slug,
              max(l.name_en) as leader_name_en,
              max(a.display_name) as author_name,
              max(re.device_hash) as author_device,
              count(*)::int as report_count,
              string_agg(distinct rp.reason, ', ' order by rp.reason) as report_reasons,
              max(rp.created_at) as latest
       from reports rp
       join reasons re on re.id = rp.reason_id
       left join leaders l on l.id = re.leader_id
       left join accounts a on a.id = re.account_id
       where rp.reason_id is not null
         and not coalesce(re.hidden, false)
       group by rp.reason_id
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_reports() to authenticated;

-- 2. Resolve one reported post: hide it (with a B violation against
-- the author + 3-strike auto-ban) or dismiss the reports.
create or replace function public.resolve_report(p_reason_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_account uuid; v_device text; v_count int;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can resolve reports.');
  end if;
  if p_action not in ('hide', 'dismiss') then
    return jsonb_build_object('error', 'action must be hide or dismiss.');
  end if;
  if p_action = 'hide' then
    update reasons set hidden = true where id = p_reason_id
    returning account_id, device_hash into v_account, v_device;
    if not found then
      return jsonb_build_object('error', 'Reason not found.');
    end if;
    -- One B violation against the AUTHOR (not the caller).
    insert into violations (account_id, device_hash, kind)
    values (v_account, v_device, 'B');
    -- Same 3-strike auto-ban rule as record_violation: count the
    -- author's violations across both their account and device rows.
    select count(*) into v_count from violations
    where (v_account is not null and account_id = v_account)
       or (v_device is not null and device_hash = v_device);
    if v_count >= 3 then
      if v_device is not null then
        insert into banned_devices (device_hash, reason)
        values (v_device, '3 violations')
        on conflict (device_hash) do nothing;
      end if;
      if v_account is not null then
        update accounts set revoked = true where id = v_account;
      end if;
    end if;
  end if;
  delete from reports where reason_id = p_reason_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.resolve_report(uuid, text) to authenticated;

-- 3. Banned devices, newest first.
create or replace function public.list_banned_devices()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can list banned devices.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select device_hash, reason, created_at
       from banned_devices
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_banned_devices() to authenticated;

-- 4. Revoked accounts, newest first.
create or replace function public.list_revoked_accounts()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can list revoked accounts.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select id, display_name, email, created_at
       from accounts
       where revoked = true
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_revoked_accounts() to authenticated;
