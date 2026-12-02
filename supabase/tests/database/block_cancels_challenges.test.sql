-- pgTAP tests for blocking cancelling the pair's open challenges
-- (20261202060119_block_cancels_challenges.sql): what's cancelled, what's left alone,
-- that a reported result still settles, and that unblocking brings nothing back.
-- Rows the functions don't write are set up as postgres.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Amy blocks Ben. Cal plays each of them once, to check other pairs aren't touched.
insert into auth.users (id, email) values
  ('f0000000-0000-0000-0000-000000000001', 'amy@test.local'),
  ('f0000000-0000-0000-0000-000000000002', 'ben@test.local'),
  ('f0000000-0000-0000-0000-000000000003', 'cal@test.local');

update public.profiles as p
   set username = v.username,
       real_name = v.username,
       open_to_challenges = true,
       onboarded_at = now()
  from (values
    ('f0000000-0000-0000-0000-000000000001'::uuid, 'amy'),
    ('f0000000-0000-0000-0000-000000000002'::uuid, 'ben'),
    ('f0000000-0000-0000-0000-000000000003'::uuid, 'cal')
  ) as v (user_id, username)
 where p.user_id = v.user_id;

-- now() is fixed for the whole transaction, so these times line up with the calls below.
-- All at Denny Courts, ranked, 60 minutes.
--   Cancelled by the block:
--     5001 Amy -> Ben pending, in 2 days
--     5002 Ben -> Amy pending, in 3 days (Ben sent it: the other direction)
--     5003 Amy -> Ben confirmed, tomorrow, not started
--     5004 Ben -> Amy confirmed, started 10 minutes ago, no result yet
--   Left alone:
--     5005 Amy -> Ben confirmed, started 30 minutes ago, Amy reports a result below
--     5006 Amy -> Ben pending, its time passed an hour ago (expired)
--     5007 Amy -> Ben declined 5 days ago
--     5008 Amy -> Ben confirmed, ended 2 hours ago, nobody started it
--     5009 Amy -> Ben confirmed, started, ended 2 days ago (past the report deadline)
--     5010 Amy -> Cal pending, in 2 days (another player)
--     5011 Cal -> Ben pending, in 2 days (another player)
insert into public.challenges
  (challenge_id, challenger_id, opponent_id, court_id, ranked, starts_at, duration_minutes,
   status, closed_at, started_at)
overriding system value
select v.id, v.challenger, v.opponent,
       (select court_id from public.courts where name = 'Denny Courts'),
       true, now() + v.starts_in, 60, v.status, now() + v.closed_in, now() + v.started_in
  from (values
    (5001, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '2 days', 'pending', null::interval, null::interval),
    (5002, 'f0000000-0000-0000-0000-000000000002'::uuid, 'f0000000-0000-0000-0000-000000000001'::uuid,
     interval '3 days', 'pending', null, null),
    (5003, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '1 day', 'confirmed', null, null),
    (5004, 'f0000000-0000-0000-0000-000000000002'::uuid, 'f0000000-0000-0000-0000-000000000001'::uuid,
     interval '-10 minutes', 'confirmed', null, interval '-10 minutes'),
    (5005, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '-30 minutes', 'confirmed', null, interval '-30 minutes'),
    (5006, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '-1 hour', 'pending', null, null),
    (5007, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '1 day', 'declined', interval '-5 days', null),
    (5008, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '-3 hours', 'confirmed', null, null),
    (5009, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '-2 days', 'confirmed', null, interval '-2 days'),
    (5010, 'f0000000-0000-0000-0000-000000000001'::uuid, 'f0000000-0000-0000-0000-000000000003'::uuid,
     interval '2 days', 'pending', null, null),
    (5011, 'f0000000-0000-0000-0000-000000000003'::uuid, 'f0000000-0000-0000-0000-000000000002'::uuid,
     interval '2 days', 'pending', null, null)
  ) as v (id, challenger, opponent, starts_in, status, closed_in, started_in);

set local role authenticated;

-- Amy reports 5005 (she won). Ben hasn't confirmed it yet when she blocks him.
select set_config('request.jwt.claims',
  '{"sub": "f0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select ok(
  public.report_result(5005, 'f0000000-0000-0000-0000-000000000001') is not null,
  'Amy reports 5005 before blocking');

-- ---------------------------------------------------------
-- Amy blocks Ben
-- ---------------------------------------------------------
select lives_ok(
  $$ select public.block_user('f0000000-0000-0000-0000-000000000002') $$,
  'Amy blocks Ben');

reset role;

select results_eq(
  $$ select challenge_id, status, closed_at from public.challenges
      where challenge_id in (5001, 5002, 5003, 5004) order by challenge_id $$,
  $$ values (5001::bigint, 'cancelled', now()),
            (5002::bigint, 'cancelled', now()),
            (5003::bigint, 'cancelled', now()),
            (5004::bigint, 'cancelled', now()) $$,
  'pending (both directions), confirmed, and started-without-a-result are cancelled now');

select is(
  (select status from public.challenges where challenge_id = 5005), 'confirmed',
  'a match with a reported result isn''t cancelled');
select is(
  (select g.status from public.games g where g.challenge_id = 5005), 'pending',
  'and its result is still waiting for Ben');

select is(
  (select status from public.challenges where challenge_id = 5006), 'pending',
  'an expired challenge stays as it was');
select results_eq(
  $$ select status, closed_at from public.challenges where challenge_id = 5007 $$,
  $$ values ('declined', now() - interval '5 days') $$,
  'a declined challenge keeps its status and date');
select is(
  (select status from public.challenges where challenge_id = 5008), 'confirmed',
  'a match that ended without being started stays as it was');
select is(
  (select status from public.challenges where challenge_id = 5009), 'confirmed',
  'a started match past the report deadline stays as it was');
select results_eq(
  $$ select challenge_id, status from public.challenges
      where challenge_id in (5010, 5011) order by challenge_id $$,
  $$ values (5010::bigint, 'pending'), (5011::bigint, 'pending') $$,
  'challenges with other players aren''t touched');

-- ---------------------------------------------------------
-- What Ben sees, and the result he can still answer
-- ---------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "f0000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);

select results_eq(
  $$ select challenge_id, status from public.list_my_challenges()
      where challenge_id in (5001, 5002) order by challenge_id $$,
  $$ values (5001::bigint, 'cancelled'), (5002::bigint, 'cancelled') $$,
  'Ben sees ordinary cancelled challenges in RECENT');

select lives_ok(
  $$ select * from public.confirm_result(
       (select game_id from public.games where challenge_id = 5005)) $$,
  'Ben can still confirm the result Amy reported');

-- ---------------------------------------------------------
-- Blocking again, and unblocking
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "f0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select lives_ok(
  $$ select public.block_user('f0000000-0000-0000-0000-000000000002') $$,
  'blocking twice is still fine');

select public.unblock_user('f0000000-0000-0000-0000-000000000002');

reset role;
select results_eq(
  $$ select challenge_id, status from public.challenges
      where challenge_id in (5001, 5002, 5003, 5004) order by challenge_id $$,
  $$ values (5001::bigint, 'cancelled'), (5002::bigint, 'cancelled'),
            (5003::bigint, 'cancelled'), (5004::bigint, 'cancelled') $$,
  'unblocking doesn''t bring the cancelled challenges back');

select * from finish();
rollback;
