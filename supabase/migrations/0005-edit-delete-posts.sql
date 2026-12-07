-- Opinion Wall — migration 0005: edit and delete your own posts (Li, 2026-12-06).
--
-- A user can edit and delete their own posts. Logged-in users own posts
-- by account_id; anonymous users own posts by device_hash (the same
-- device identity used for anonymous posting). Nobody else can edit or
-- delete a post — the ownership check lives inside the functions.
--
-- Edit: only the reason text and the source link can change. The STANCE
-- cannot change (the stance is the vote; to change it, delete and repost).
-- An edit re-runs the collapse check on the client (collapseFor in
-- lib/moderation.ts): a serious allegation without a source becomes
-- collapsed + labeled "unsubstantiated"; adding a source uncollapses it.
-- A direct violent threat is refused client-side before this RPC is
-- called — this RPC trusts the client's collapse label (the same pattern
-- as post_reason) and only validates that the label is in the allowed
-- set. edited_at is set on every successful edit.
--
-- Delete: the row is deleted. Votes are derived from posts, so the
-- score/grade recalculate automatically. Likes/dislikes and reports on
-- the post go away with it (endorsements/reports/rebuttal follow-ups
-- reference reasons(id) ON DELETE CASCADE). A rebuttal post that quoted
-- this one survives with rebutting_id set to NULL (ON DELETE SET NULL)
-- and rebutting_deleted set to true, so its quote header renders
-- "Original post deleted" instead of the quote. After deleting, the user
-- can post again on that leader (the one-post-per-leader slot is freed).
-- Points already awarded (e.g. +15 for 10 likes) are NOT clawed back.
--
-- Run this in the Supabase SQL Editor AFTER migration 0004, BEFORE
-- pushing the frontend that uses it.

alter table reasons add column if not exists edited_at timestamptz;
-- Marker for a rebuttal whose target was deleted: the FK sets
-- rebutting_id to NULL on delete, so without this flag the client could
-- not tell "was a rebuttal, target gone" from "never a rebuttal". The
-- post card renders "Original post deleted" instead of the quote header.
alter table reasons add column if not exists rebutting_deleted boolean not null default false;

-- ============================================================================
-- RPC: edit_reason — owner-only edit of text + source link.
-- ============================================================================
create or replace function public.edit_reason(
  p_reason_id uuid, p_text text, p_source_url text, p_source_type text,
  p_collapse_label text, p_device_hash text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_row reasons%rowtype;
  v_collapsed boolean := false;
begin
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
  -- The collapse label comes from the client screen (lib/moderation) and
  -- only affects display (collapsed + label), never publishability. A
  -- direct violent threat is refused client-side before this RPC is
  -- called (see post_reason for the same pattern).
  if p_collapse_label is not null and p_collapse_label not in ('unsubstantiated','vulgar','personal_attack','graphic') then
    return jsonb_build_object('error', 'Invalid collapse label.');
  end if;
  v_collapsed := p_collapse_label is not null;
  select * into v_row from reasons where id = p_reason_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  -- Ownership: a logged-in user owns posts with account_id = their id;
  -- an anonymous post is owned by the device that posted it.
  v_uid := auth.uid();
  if v_uid is not null then
    if v_row.account_id is distinct from v_uid then
      return jsonb_build_object('error', 'You can only edit your own posts.');
    end if;
  else
    if v_row.account_id is not null or v_row.device_hash is distinct from p_device_hash then
      return jsonb_build_object('error', 'You can only edit your own posts.');
    end if;
  end if;
  -- NOTE: p_source_type is accepted for symmetry with the composer but
  -- not stored — the reasons table has no source_type column; the client
  -- re-detects the type from the URL on every render.
  update reasons set
    text = trim(p_text),
    source_url = nullif(trim(coalesce(p_source_url, '')), ''),
    collapsed = v_collapsed,
    collapse_label = p_collapse_label,
    edited_at = now()
  where id = p_reason_id;
  return jsonb_build_object('id', p_reason_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label, 'edited_at', now());
end;
$$;

-- ============================================================================
-- RPC: delete_reason — owner-only delete.
-- ============================================================================
create or replace function public.delete_reason(p_reason_id uuid, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_row reasons%rowtype;
begin
  select * into v_row from reasons where id = p_reason_id;
  if v_row.id is null then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  -- Ownership: same rule as edit_reason.
  v_uid := auth.uid();
  if v_uid is not null then
    if v_row.account_id is distinct from v_uid then
      return jsonb_build_object('error', 'You can only delete your own posts.');
    end if;
  else
    if v_row.account_id is not null or v_row.device_hash is distinct from p_device_hash then
      return jsonb_build_object('error', 'You can only delete your own posts.');
    end if;
  end if;
  -- Mark rebuttals quoting this post: their target is gone, so the
  -- post card renders "Original post deleted" instead of the quote
  -- header (the FK then sets their rebutting_id to NULL).
  update reasons set rebutting_deleted = true where rebutting_id = p_reason_id;
  delete from reasons where id = p_reason_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.edit_reason(uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function public.delete_reason(uuid, text) to anon, authenticated;
