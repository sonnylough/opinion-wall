-- Opinion Wall — owner-only user management (Li, 2026-12-07).
-- The owner adjusts a registered user's points (= level), Certified
-- Contributor, Pro time, revoked (ban), and owner flag from the /admin
-- Users tab. Run in the Supabase SQL Editor BEFORE pushing the
-- frontend that uses it. Idempotent: safe to run twice.
--
-- Levels are NOT stored: they are computed from points (profile page):
--   points >= 100 -> Gold Star member; >= 30 -> Silver Star member;
--   else Bronze Star member. So "adjusting a level" = setting points.
-- Permissions live on accounts: is_owner (sees /admin + all owner
-- RPCs), certified (Certified Contributor, ★, no nomination daily
-- limit), revoked (account suspended, cannot post, login signs out),
-- pro_until (Pro: 4000-char posts + Pro tools while in the future),
-- supporter_tier (paid tier 'supporter'/'pro', set by payment only —
-- NOT adjustable here; granting Pro uses pro_until instead).
--
-- list_users (below, owner-only): every registered account, newest
-- first. The accounts table is self-read only by RLS, so the owner
-- cannot list other users without this SECURITY DEFINER RPC. Emails
-- are shown ONLY to the owner, inside /admin — never to anyone else.
-- admin_set_user (below, owner-only): set only the fields passed
-- (NULL = no change). p_pro_days: NULL = no change, 0 = revoke Pro
-- (pro_until = NULL), > 0 = grant/extend Pro by that many days from
-- max(now, current pro_until). The owner can NEVER change their own
-- is_owner flag (prevents locking themselves out of /admin). Every
-- change is logged to admin_activity.

create or replace function public.list_users()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can list users.');
  end if;
  return coalesce(
    (select jsonb_agg(row_to_json(t) order by t.created_at desc)
     from (
       select id, email, display_name, points, nominations, certified,
              revoked, is_owner, pro_until, supporter_tier, created_at
       from accounts
     ) t),
    '[]'::jsonb
  );
end;
$$;

create or replace function public.admin_set_user(
  p_account_id uuid,
  p_points int default null,
  p_certified boolean default null,
  p_revoked boolean default null,
  p_is_owner boolean default null,
  p_pro_days int default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_row accounts%rowtype; v_changes text[] := '{}';
  v_new_pro timestamptz;
begin
  v_uid := auth.uid();
  if v_uid is null or not is_owner(v_uid) then
    return jsonb_build_object('error', 'Only the site owner can change users.');
  end if;
  select * into v_row from accounts where id = p_account_id;
  if v_row.id is null then return jsonb_build_object('error', 'User not found.'); end if;
  -- Never let the owner remove (or grant) their own owner flag from
  -- this panel: a misclick must not lock the owner out of /admin.
  if p_is_owner is not null and p_account_id = v_uid then
    return jsonb_build_object('error', 'You cannot change your own owner flag.');
  end if;
  if p_points is not null then
    if p_points < 0 then return jsonb_build_object('error', 'Points cannot be negative.'); end if;
    if p_points <> v_row.points then
      v_changes := array_append(v_changes, 'points ' || v_row.points || ' -> ' || p_points);
    end if;
  end if;
  if p_certified is not null and p_certified <> v_row.certified then
    v_changes := array_append(v_changes, case when p_certified then 'certified: granted' else 'certified: revoked' end);
  end if;
  if p_revoked is not null and p_revoked <> v_row.revoked then
    v_changes := array_append(v_changes, case when p_revoked then 'account: banned' else 'account: unbanned' end);
  end if;
  if p_is_owner is not null and p_is_owner <> v_row.is_owner then
    v_changes := array_append(v_changes, case when p_is_owner then 'owner: granted' else 'owner: removed' end);
  end if;
  v_new_pro := v_row.pro_until;
  if p_pro_days is not null then
    if p_pro_days = 0 then
      v_new_pro := null;
      if v_row.pro_until is not null then v_changes := array_append(v_changes, 'Pro: revoked'); end if;
    elsif p_pro_days > 0 then
      v_new_pro := greatest(now(), coalesce(v_row.pro_until, now())) + make_interval(days => p_pro_days);
      v_changes := array_append(v_changes, 'Pro: +' || p_pro_days || ' days');
    else
      return jsonb_build_object('error', 'Pro days must be 0 or more.');
    end if;
  end if;
  if array_length(v_changes, 1) is null then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;
  update accounts
  set points = coalesce(p_points, points),
      certified = coalesce(p_certified, certified),
      revoked = coalesce(p_revoked, revoked),
      is_owner = coalesce(p_is_owner, is_owner),
      pro_until = v_new_pro
  where id = p_account_id;
  insert into admin_activity (kind, actor, summary, target_type, target_slug)
  values ('user_updated', 'owner',
          'User ' || v_row.display_name || ' (' || v_row.email || '): ' || array_to_string(v_changes, '; '),
          'account', v_row.email);
  return jsonb_build_object('ok', true, 'changed', true);
end;
$$;

grant execute on function public.list_users() to authenticated;
grant execute on function public.admin_set_user(uuid, int, boolean, boolean, boolean, int) to authenticated;
