-- Opinion Wall — extreme-convenience add flow + auto-review + activity
-- tracking (Li, 2026-12-07).
--
-- The owner said the old add-person flow (edit leaders.ts, git push,
-- run seed-leaders.mjs, run SQL) is unacceptable: adding a leader or a
-- portrait must work from the website alone, no git / seed / SQL for
-- the owner. This migration is the database half of that:
--
--  1. leaders.admin_added — marks leaders added from the site (via
--     /admin or the auto-review function) instead of the seed. The
--     seed's stale-cleanup must NEVER delete them (see
--     seed-leaders.mjs, updated alongside this migration).
--  2. figure_nominations.auto_note — why an auto-review left a
--     nomination pending (human review needed). Never auto-reject.
--  3. add_leader(...) — owner-only: insert one leader into the
--     directory (dup check by slug OR wikidata_id). Returns
--     {ok, slug} or {error}.
--  4. approve_nomination_and_add(...) — owner-only: approve a
--     nomination AND add the figure to the directory in ONE
--     transaction (add_leader + review_nomination, so the +20 points
--     and certification still apply). Any failure rolls everything
--     back. This is what the /admin Approve button now calls — the
--     old approve-without-adding gap (Wang Xinwei, 2026-12-07) is
--     closed for good.
--  5. remove_leader(p_slug) — owner-only undo for a bad (auto-)
--     approval: delete the leader row (posts/votes cascade per the
--     FKs) and log it.
--  6. admin_activity + list_activity() — the tracking log the owner
--     asked for: every admin action (approvals, adds, removals,
--     report resolutions, auto-reviews) writes one row, newest 100
--     listed in the /admin Activity tab.
--  7. resolve_report is re-created here with an activity insert
--     added (its 0011 body is otherwise unchanged).
--
-- Run in the Supabase SQL Editor (with 0011 if not run yet), then
-- reload /admin. The Edge Functions auto-review-nomination (new)
-- and review-portrait (auto-approve on pass) are deployed separately
-- via the Dashboard editor.

-- 1. admin_added flag on leaders + auto_note on nominations.
alter table leaders add column if not exists admin_added boolean not null default false;
alter table figure_nominations add column if not exists auto_note text;

-- 2. Activity log.
create table if not exists admin_activity (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  actor text not null default 'auto',
  summary text not null,
  target_type text,
  target_slug text,
  created_at timestamptz not null default now()
);
alter table admin_activity enable row level security;

create or replace function public.list_activity()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can view activity.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select id, kind, actor, summary, target_type, target_slug, created_at
       from admin_activity
       order by created_at desc
       limit 100
     ) t),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_activity() to authenticated;

-- 3. Add one leader to the directory (owner-only).
create or replace function public.add_leader(
  p_slug text, p_name_en text, p_name_zh text,
  p_country_code text, p_country_en text, p_country_zh text,
  p_continent text, p_role_en text, p_role_zh text,
  p_wikidata_id text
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
    null, null,
    p_continent in ('Global', 'Regional'),
    true
  );
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_added', 'owner', 'Added to the directory: ' || trim(p_name_en) || ' (' || p_slug || ')', 'leader', p_slug);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;

grant execute on function public.add_leader(text, text, text, text, text, text, text, text, text, text) to authenticated;

-- 4. Approve a nomination AND add the figure, in one transaction.
-- add_leader runs first (dup check by slug/QID); review_nomination
-- then awards the +20 points and counts toward certification. Any
-- error raises, rolling everything back.
create or replace function public.approve_nomination_and_add(
  p_nomination_id uuid, p_slug text, p_name_zh text,
  p_country_code text, p_country_en text, p_country_zh text,
  p_continent text, p_role_en text, p_role_zh text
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
    p_slug, v_nom.name, p_name_zh,
    p_country_code, p_country_en, p_country_zh,
    p_continent, p_role_en, p_role_zh,
    v_nom.wikidata_id
  ) into v_add;
  if v_add ->> 'error' is not null then
    raise exception '%', v_add ->> 'error';
  end if;
  select review_nomination(p_nomination_id, true, null) into v_rev;
  if v_rev ->> 'error' is not null then
    raise exception '%', v_rev ->> 'error';
  end if;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('nomination_approved', 'owner', 'Nomination approved and added: ' || v_nom.name || ' (' || p_slug || ')', 'nomination', p_slug);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;

grant execute on function public.approve_nomination_and_add(uuid, text, text, text, text, text, text, text, text) to authenticated;

-- 5. Remove a leader from the directory (owner-only undo for a bad
-- auto-approval). Posts, votes, tags and rebuttals cascade per the
-- FKs in schema.sql.
create or replace function public.remove_leader(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can remove leaders.');
  end if;
  select name_en into v_name from leaders where slug = p_slug;
  if v_name is null then
    return jsonb_build_object('error', 'Leader not found.');
  end if;
  delete from leaders where slug = p_slug;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('leader_removed', 'owner', 'Removed from the directory: ' || v_name || ' (' || p_slug || ')', 'leader', p_slug);
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.remove_leader(text) to authenticated;

-- 6. resolve_report, re-created from 0011 with an activity insert
-- added (body otherwise unchanged: 'hide' sets reasons.hidden and
-- records one 'B' violation against the AUTHOR + 3-strike auto-ban;
-- 'dismiss' only clears the reports; both delete the report rows).
create or replace function public.resolve_report(p_reason_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_account uuid; v_device text; v_count int; v_slug text; v_lname text;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can resolve reports.');
  end if;
  if p_action not in ('hide', 'dismiss') then
    return jsonb_build_object('error', 'action must be hide or dismiss.');
  end if;
  select l.slug, l.name_en into v_slug, v_lname
  from reasons re left join leaders l on l.id = re.leader_id
  where re.id = p_reason_id;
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
  if v_lname is not null then
    insert into admin_activity (kind, actor, summary, target_type, target_slug)
    values ('report_resolved', 'owner', 'Report resolved (' || p_action || '): post on ' || v_lname, 'leader', v_slug);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.resolve_report(uuid, text) to authenticated;

-- 7. list_figure_nominations, re-created from 0010 with auto_note
-- added to the select (the auto-review function writes the reason a
-- nomination was left pending here; the owner sees it on the card).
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
              n.review_note, n.auto_note, n.created_at,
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
