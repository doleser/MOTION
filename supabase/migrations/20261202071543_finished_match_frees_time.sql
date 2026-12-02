-- =========================================================
-- A finished match frees its time
-- =========================================================
-- Before this, a confirmed match held its time until its scheduled end (starts_at +
-- duration_minutes), even when the players started early and the result was already
-- settled. So after an 11:30 match finished at 11:40, neither player could send,
-- accept, or start another match that overlapped 11:30-12:30 until 12:30.
--
-- Now a match is finished once its result is settled: confirmed (by the other player
-- or auto-confirm) or disputed (voided). A finished match no longer blocks its time in:
--   - has_overlapping_match: sending and accepting ("You already have a match at that
--     time." / "Time no longer available.")
--   - start_match: "You have another match right now." / "Time no longer available."
--
-- Still blocking, as before:
--   - a match with no result yet, even if it started early: the players may still be
--     playing, and the app can't know they're done until a result comes in
--   - a match whose result is waiting for the other player to confirm or dispute it
--
-- Same arguments, return types, errors, and grants (create or replace keeps grants).


-- =========================================================
-- match_finished
-- =========================================================
-- True if the challenge's result is settled: its game is confirmed or voided.
-- Internal helper for the functions below, not callable by clients.
create function public.match_finished(p_challenge_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.games g
     where g.challenge_id = p_challenge_id
       and g.status in ('confirmed', 'voided')
  );
$$;

revoke execute on function public.match_finished(bigint) from public, anon, authenticated;


-- =========================================================
-- has_overlapping_match
-- =========================================================
-- Same as before, except a finished match doesn't count.
create or replace function public.has_overlapping_match(
  p_uid uuid,
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_ignore_id bigint default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
     where p_uid in (c.challenger_id, c.opponent_id)
       and c.status = 'confirmed'
       and c.challenge_id is distinct from p_ignore_id
       and c.starts_at + make_interval(mins => c.duration_minutes) > now()
       and c.starts_at < p_starts_at + make_interval(mins => p_duration_minutes)
       and p_starts_at < c.starts_at + make_interval(mins => c.duration_minutes)
       and not public.match_finished(c.challenge_id)
  );
$$;


-- =========================================================
-- start_match
-- =========================================================
-- Same as in 20261125032337_early_match_start.sql, except another started match that
-- is finished doesn't block starting this one.
create or replace function public.start_match(p_challenge_id bigint)
returns setof public.challenge_row
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_c   public.challenges;
  v_opp uuid;
  v_end timestamptz;
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  v_c := public.lock_my_challenge(v_uid, p_challenge_id);

  -- Pending, declined, and cancelled challenges aren't matches.
  if v_c.status <> 'confirmed' then
    raise exception 'Challenge not found.' using errcode = '22023';
  end if;
  if v_c.started_at is not null then
    raise exception 'Match already started.' using errcode = '22023';
  end if;

  v_end := v_c.starts_at + make_interval(mins => v_c.duration_minutes::integer);
  if now() >= v_end then
    raise exception 'Match ended.' using errcode = '22023';
  end if;
  if now() < v_c.starts_at - interval '30 minutes' then
    raise exception 'Check-in is not open.' using errcode = '22023';
  end if;

  perform public.lock_players(v_c.challenger_id, v_c.opponent_id);

  -- Both at the match's court with an active check-in (same test as match_readiness).
  if (select count(distinct user_id)
        from public.check_ins
       where user_id in (v_c.challenger_id, v_c.opponent_id)
         and court_id = v_c.court_id
         and checked_out_at is null
         and expires_at > now()) < 2
  then
    raise exception 'Both players must be checked in.' using errcode = '22023';
  end if;

  -- Another started match that hasn't reached its scheduled end and isn't finished
  -- (no confirmed or disputed result yet). The caller's first, so they get the
  -- message that's about them.
  v_opp := case when v_c.challenger_id = v_uid then v_c.opponent_id else v_c.challenger_id end;
  if exists (
       select 1 from public.challenges c
        where v_uid in (c.challenger_id, c.opponent_id)
          and c.challenge_id <> v_c.challenge_id
          and c.status = 'confirmed'
          and c.started_at is not null
          and now() < c.starts_at + make_interval(mins => c.duration_minutes)
          and not public.match_finished(c.challenge_id)
     )
  then
    raise exception 'You have another match right now.' using errcode = '22023';
  end if;
  if exists (
       select 1 from public.challenges c
        where v_opp in (c.challenger_id, c.opponent_id)
          and c.challenge_id <> v_c.challenge_id
          and c.status = 'confirmed'
          and c.started_at is not null
          and now() < c.starts_at + make_interval(mins => c.duration_minutes)
          and not public.match_finished(c.challenge_id)
     )
  then
    raise exception 'Time no longer available.' using errcode = '22023';
  end if;

  update public.challenges
     set started_at = now()
   where challenge_id = v_c.challenge_id;

  return query select * from public.challenge_rows(v_uid) r where r.challenge_id = v_c.challenge_id;
end;
$$;
