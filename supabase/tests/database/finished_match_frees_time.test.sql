-- pgTAP tests for a finished match freeing its time
-- (20261202071543_finished_match_frees_time.sql): sending, accepting, and starting a
-- match while another one's scheduled window is still open. A confirmed or disputed
-- result frees the time; a pending result, a started match with no result, and a match
-- that hasn't started still block it.
-- Rows the functions don't write are set up as postgres.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email)
select ('a1000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, u || '@test.local'
  from unnest(array['amy','ben','cal','dee','eve','fay','gus','hal','ivy','joe',
                    'kim','lou','moe','ned','oli','pat','ray','sam','uma'])
       with ordinality as t (u, n);

update public.profiles as p
   set username = u.email_name, real_name = u.email_name,
       open_to_challenges = true, onboarded_at = now()
  from (select id, split_part(email, '@', 1) as email_name
          from auth.users where email like '%@test.local'
           and id::text like 'a1000000-%') as u
 where p.user_id = u.id;

-- Shorthand for the ids: amy = ...01, ben = ...02, and so on in the list above.
--   amy 01  ben 02  cal 03  dee 04  eve 05  fay 06  gus 07  hal 08  ivy 09  joe 10
--   kim 11  lou 12  moe 13  ned 14  oli 15  pat 16  ray 17  sam 18  uma 19

-- now() is fixed for the whole transaction. All at Denny Courts, ranked, confirmed.
-- The old matches run from 10 minutes ago to 50 minutes from now:
--   6001 Amy -> Ben, started: Amy reports, Ben confirms   (finished)
--   6002 Cal -> Dee, started: Cal reports, Dee disputes   (finished)
--   6003 Eve -> Fay, started: Eve reports, no answer yet  (still blocks)
--   6004 Gus -> Hal, started, no result                   (still blocks)
--   6005 Ivy -> Joe, in 5 minutes for 60, not started     (still blocks)
-- New challenges are for T = 40 minutes from now, 15 minutes long, which overlaps all
-- of those. The matches to start run from 5 to 35 minutes from now (before T):
--   6010 Ben -> Pat   6011 Dee -> Ray   6012 Eve -> Sam   6013 Uma -> Gus
insert into public.challenges
  (challenge_id, challenger_id, opponent_id, court_id, ranked, starts_at, duration_minutes,
   status, started_at)
overriding system value
select v.id,
       ('a1000000-0000-0000-0000-0000000000' || v.a)::uuid,
       ('a1000000-0000-0000-0000-0000000000' || v.b)::uuid,
       (select court_id from public.courts where name = 'Denny Courts'),
       true, now() + v.starts_in, v.mins, 'confirmed', now() + v.started_in
  from (values
    (6001, '01', '02', interval '-10 minutes', 60, interval '-10 minutes'),
    (6002, '03', '04', interval '-10 minutes', 60, interval '-10 minutes'),
    (6003, '05', '06', interval '-10 minutes', 60, interval '-10 minutes'),
    (6004, '07', '08', interval '-10 minutes', 60, interval '-10 minutes'),
    (6005, '09', '10', interval '5 minutes',   60, null::interval),
    (6010, '02', '16', interval '5 minutes',   30, null),
    (6011, '04', '17', interval '5 minutes',   30, null),
    (6012, '05', '18', interval '5 minutes',   30, null),
    (6013, '19', '07', interval '5 minutes',   30, null)
  ) as v (id, a, b, starts_in, mins, started_in);

-- Pending challenges for T, to accept: Moe -> Ben, Ned -> Fay, Eve -> Oli.
insert into public.challenges
  (challenge_id, challenger_id, opponent_id, court_id, ranked, starts_at, duration_minutes)
overriding system value
select v.id,
       ('a1000000-0000-0000-0000-0000000000' || v.a)::uuid,
       ('a1000000-0000-0000-0000-0000000000' || v.b)::uuid,
       (select court_id from public.courts where name = 'Denny Courts'),
       true, now() + interval '40 minutes', 15
  from (values (6020, '13', '02'), (6021, '14', '06'), (6022, '05', '15'))
    as v (id, a, b);

-- The players in the matches to start are checked in at Denny.
insert into public.check_ins (user_id, court_id)
select ('a1000000-0000-0000-0000-0000000000' || n)::uuid,
       (select court_id from public.courts where name = 'Denny Courts')
  from unnest(array['02','16','04','17','05','18','19','07']) as n;

set local role authenticated;

-- ---------------------------------------------------------
-- Settle 6001 (confirmed), 6002 (disputed), 6003 (reported only)
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select public.report_result(6001, 'a1000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select * from public.confirm_result(
  (select game_id from public.get_challenge(6001)));

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000003", "role": "authenticated"}', true);
select public.report_result(6002, 'a1000000-0000-0000-0000-000000000003');
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
select public.dispute_result(
  (select game_id from public.get_challenge(6002)));

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
select public.report_result(6003, 'a1000000-0000-0000-0000-000000000005');

reset role;
select results_eq(
  $$ select c.challenge_id, g.status from public.challenges c
       join public.games g on g.challenge_id = c.challenge_id
      where c.challenge_id in (6001, 6002, 6003) order by c.challenge_id $$,
  $$ values (6001::bigint, 'confirmed'), (6002::bigint, 'voided'), (6003::bigint, 'pending') $$,
  'setup: 6001 confirmed, 6002 disputed, 6003 waiting for Fay');
select ok(
  (select now() < starts_at + make_interval(mins => duration_minutes)
     from public.challenges where challenge_id = 6001),
  'setup: 6001''s scheduled end is still ahead');

set local role authenticated;

-- ---------------------------------------------------------
-- Sending a challenge for T
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select ok(
  set_config('test.amy_kim', public.create_challenge(
    'a1000000-0000-0000-0000-000000000011', true,
    (select court_id from public.courts where name = 'Denny Courts'),
    now() + interval '40 minutes', 15)::text, true) is not null,
  'Amy can send: her match has a confirmed result');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000003", "role": "authenticated"}', true);
select ok(
  set_config('test.cal_lou', public.create_challenge(
    'a1000000-0000-0000-0000-000000000012', true,
    (select court_id from public.courts where name = 'Denny Courts'),
    now() + interval '40 minutes', 15)::text, true) is not null,
  'Cal can send: his match was disputed');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
select throws_ok(
  $$ select public.create_challenge('a1000000-0000-0000-0000-000000000011', true,
       (select court_id from public.courts where name = 'Denny Courts'),
       now() + interval '40 minutes', 15) $$,
  '22023', 'You already have a match at that time.',
  'Eve can''t: her result is still waiting for Fay');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000007", "role": "authenticated"}', true);
select throws_ok(
  $$ select public.create_challenge('a1000000-0000-0000-0000-000000000011', true,
       (select court_id from public.courts where name = 'Denny Courts'),
       now() + interval '40 minutes', 15) $$,
  '22023', 'You already have a match at that time.',
  'Gus can''t: his match started and has no result');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000009", "role": "authenticated"}', true);
select throws_ok(
  $$ select public.create_challenge('a1000000-0000-0000-0000-000000000011', true,
       (select court_id from public.courts where name = 'Denny Courts'),
       now() + interval '40 minutes', 15) $$,
  '22023', 'You already have a match at that time.',
  'Ivy can''t: her match hasn''t started');

-- ---------------------------------------------------------
-- Accepting a challenge for T
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000011", "role": "authenticated"}', true);
select is(
  (select status from public.accept_challenge(current_setting('test.amy_kim')::bigint)),
  'confirmed', 'Kim can accept Amy''s: the challenger''s match is finished');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000012", "role": "authenticated"}', true);
select is(
  (select status from public.accept_challenge(current_setting('test.cal_lou')::bigint)),
  'confirmed', 'Lou can accept Cal''s: the challenger''s match was disputed');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select is(
  (select status from public.accept_challenge(6020)),
  'confirmed', 'Ben can accept: his own match is finished');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
select throws_ok(
  $$ select * from public.accept_challenge(6021) $$,
  '22023', 'You already have a match at that time.',
  'Fay can''t accept: she hasn''t answered Eve''s result');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000015", "role": "authenticated"}', true);
select throws_ok(
  $$ select * from public.accept_challenge(6022) $$,
  '22023', 'Time no longer available.',
  'Oli can''t accept Eve''s: the challenger''s result is still pending');

-- ---------------------------------------------------------
-- Starting a match while another started one's window is open
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select is(
  (select started_at from public.start_match(6010)), now(),
  'Ben can start his next match: the last one is confirmed');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
select is(
  (select started_at from public.start_match(6011)), now(),
  'Dee can start her next match: the last one was disputed');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
select throws_ok(
  $$ select * from public.start_match(6012) $$,
  '22023', 'You have another match right now.',
  'Eve can''t: her last result is still pending');

select set_config('request.jwt.claims',
  '{"sub": "a1000000-0000-0000-0000-000000000019", "role": "authenticated"}', true);
select throws_ok(
  $$ select * from public.start_match(6013) $$,
  '22023', 'Time no longer available.',
  'Uma can''t: her opponent Gus is still in a match with no result');

select * from finish();
rollback;
