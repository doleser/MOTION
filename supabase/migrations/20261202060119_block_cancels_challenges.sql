-- =========================================================
-- Blocking cancels the pair's open challenges
-- =========================================================
-- Before this, block_user only saved the block. Every challenge between the two players
-- stayed in both inboxes, but accept, decline, cancel, start, and report all refuse a
-- blocked pair with 'Challenge not found.'. So the challenge was stuck until it
-- expired, and the blocked player could guess the block from that error.
--
-- Now block_user also cancels these challenges between the two players, in either
-- direction:
--   - pending, and not expired yet (starts_at hasn't passed)
--   - confirmed and not started, until the scheduled end (the same window as
--     cancel_challenge)
--   - started with no result yet, until the report deadline (24 hours after the
--     scheduled end, like report_result)
-- They become 'cancelled' and move to RECENT, like the overlap rule's cancellations in
-- 20261122020816_challenge_overlap.sql. Nothing says why, so the blocked player sees an
-- ordinary cancelled challenge.
--
-- Left alone:
--   - a challenge with a result (a games row). Confirm, dispute, and auto-confirm don't
--     check blocks, so it still settles, and a game that was played still counts. This
--     also stops blocking from being a way to erase a loss.
--   - challenges that are already over: declined, cancelled, expired, or ended with no
--     result. Their history doesn't change.
--
-- Unblocking doesn't bring anything back: send a new challenge.
--
-- Same arguments, return type, errors, and grants as before (create or replace keeps
-- the grants).


create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if p_user_id is null or not exists (select 1 from public.profiles where user_id = p_user_id) then
    raise exception 'Player not found.' using errcode = '22023';
  end if;
  if p_user_id = v_uid then
    raise exception 'You cannot block yourself.' using errcode = '22023';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (v_uid, p_user_id)
  on conflict (blocker_id, blocked_id) do nothing;

  -- Lock the pair's open challenges first, in their own statement. If a player is
  -- reporting a result or accepting right now, this waits for them to finish. The
  -- update below then runs with a fresh view of the data, so it sees the result
  -- they just posted (and leaves that challenge alone).
  perform 1
     from public.challenges
    where ((challenger_id = v_uid and opponent_id = p_user_id)
        or (challenger_id = p_user_id and opponent_id = v_uid))
      and status in ('pending', 'confirmed')
    order by challenge_id
      for update;

  update public.challenges c
     set status = 'cancelled',
         closed_at = now()
   where ((c.challenger_id = v_uid and c.opponent_id = p_user_id)
       or (c.challenger_id = p_user_id and c.opponent_id = v_uid))
     and not exists (select 1 from public.games g where g.challenge_id = c.challenge_id)
     and (
           -- pending, not expired
           (c.status = 'pending' and c.starts_at > now())
           -- confirmed, not started, before the scheduled end
        or (c.status = 'confirmed' and c.started_at is null
            and now() < c.starts_at + make_interval(mins => c.duration_minutes::integer))
           -- started, no result, before the report deadline
        or (c.status = 'confirmed' and c.started_at is not null
            and now() <= c.starts_at + make_interval(mins => c.duration_minutes::integer)
                         + interval '24 hours')
         );
end;
$$;
