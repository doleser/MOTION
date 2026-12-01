-- =========================================================
-- reports, and report_user
-- =========================================================
-- One row = "reporter reported reported, for this reason". Reports are kept for the team
-- to review in the Supabase dashboard; nothing in the app reads them back.
--
-- Privacy rule: no client can read this table, not even the reporter's own rows. The
-- reported player must never learn that anyone reported them, so there is no select
-- policy, and every privilege is revoked. All writes go through report_user.
--
-- Blocks: reporting ignores them. A player who just blocked someone can still report
-- them, and a player who was blocked can still report the blocker. Neither call reveals
-- the block, because report_user only checks that the profile exists.
--
-- Rules:
--   - The reason is free text, 1 to 500 characters (code points, not bytes). Spaces, tabs,
--     and line breaks around it are trimmed, so a reason of only whitespace is refused.
--   - The same player can report the same other player once every 24 hours. This stops
--     double taps and spam; it is the same cooldown length as a declined challenge.
--
-- Errors follow errors.ts: not signed in is 42501 'Not signed in.'; everything else is
-- 22023 with one of these fixed messages (fromSafetyError in errors.ts maps them):
--   'Player not found.'           -> player_not_found
--   'Reason is required.'         -> invalid_report_reason
--   'Reason is too long.'         -> invalid_report_reason
--   'Already reported.'           -> already_reported
-- 'You cannot report yourself.' is not mapped: the app never offers it, so it would be
-- a bug on the client's side and shows the generic message.

create table public.reports (
  report_id   bigint generated always as identity primary key,
  -- Deleting an account deletes the reports it filed and the reports about it, like
  -- every other table that points at profiles.
  reporter_id uuid not null references public.profiles (user_id) on delete cascade,
  reported_id uuid not null references public.profiles (user_id) on delete cascade,
  reason      text not null,
  created_at  timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_id),
  -- Stored trimmed, so a reason of only whitespace cannot get in. Keep 500 in sync with
  -- MAX_REPORT_REASON_LENGTH in src/services/reports.ts.
  constraint reports_reason_length
    check (reason = btrim(reason, E' \t\r\n') and char_length(reason) between 1 and 500)
);

-- "Did this player already report that one recently?" (the 24 hour rule).
create index reports_reporter_idx on public.reports (reporter_id, reported_id, created_at desc);

-- "What has been reported about this player?" (review), and deleting a profile.
create index reports_reported_idx on public.reports (reported_id);

-- RLS on with no policy denies every row. The revoke removes the table privileges that
-- Supabase grants to anon and authenticated by default, so a client gets a permission
-- error instead of an empty result.
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- ---------------------------------------------------------------
-- report_user(user_id, reason) -> void
-- ---------------------------------------------------------------
create or replace function public.report_user(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''), E' \t\r\n');
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if p_user_id is null or not exists (select 1 from public.profiles where user_id = p_user_id) then
    raise exception 'Player not found.' using errcode = '22023';
  end if;
  if p_user_id = v_uid then
    raise exception 'You cannot report yourself.' using errcode = '22023';
  end if;
  if v_reason = '' then
    raise exception 'Reason is required.' using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Reason is too long.' using errcode = '22023';
  end if;
  if exists (
    select 1
      from public.reports
     where reporter_id = v_uid
       and reported_id = p_user_id
       and created_at > now() - interval '24 hours'
  ) then
    raise exception 'Already reported.' using errcode = '22023';
  end if;

  insert into public.reports (reporter_id, reported_id, reason)
  values (v_uid, p_user_id, v_reason);
end;
$$;

-- A new function is executable by PUBLIC (and Supabase also grants anon).
revoke execute on function public.report_user(uuid, text) from public, anon;
grant execute on function public.report_user(uuid, text) to authenticated;
