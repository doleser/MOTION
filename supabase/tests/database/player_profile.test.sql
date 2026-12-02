-- pgTAP tests for player_profile: what it returns, who it leaves out, blocks in both
-- directions, and grants.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'cara@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'dana@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'erin@test.local'),
  ('66666666-6666-6666-6666-666666666666', 'finn@test.local');

-- Everyone has finished sign-up except Erin (not onboarded) and Finn (onboarded but no
-- username, which the table allows). A finished profile always has a real name
-- (profiles_real_name_required), so there is no such case to test. Bob has turned off
-- "open to challenges".
update public.profiles as p
   set username = v.username,
       real_name = v.real_name,
       elo = v.elo,
       open_to_challenges = v.open,
       onboarded_at = v.onboarded_at
  from (values
    ('11111111-1111-1111-1111-111111111111'::uuid, 'alice', 'Alice Adams', 1000, true, now()),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'bob', 'Bob Brown', 1300, false, now()),
    ('33333333-3333-3333-3333-333333333333'::uuid, 'cara', 'Cara Chen', 1100, true, now()),
    ('44444444-4444-4444-4444-444444444444'::uuid, 'dana', 'Dana Diaz', 1200, true, now()),
    ('55555555-5555-5555-5555-555555555555'::uuid, 'erin', 'Erin Evans', 800, true, null),
    ('66666666-6666-6666-6666-666666666666'::uuid, null, 'Finn Fox', 800, true, now())
  ) as v(user_id, username, real_name, elo, open, onboarded_at)
 where p.user_id = v.user_id;

-- Alice blocked Cara. Dana blocked Alice.
insert into public.blocks (blocker_id, blocked_id) values
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- ---------------------------------------------------------------
-- Alice looks at other players
-- ---------------------------------------------------------------
select results_eq(
  $$ select user_id, real_name, username, elo, open_to_challenges
       from public.player_profile('22222222-2222-2222-2222-222222222222') $$,
  $$ values ('22222222-2222-2222-2222-222222222222'::uuid, 'Bob Brown'::text, 'bob'::text, 1300, false) $$,
  'a finished profile comes back, including open_to_challenges'
);

select is(
  (select count(*)::int from public.player_profile('11111111-1111-1111-1111-111111111111')),
  1,
  'a player can open their own profile'
);

select throws_ok(
  $$ select * from public.player_profile('33333333-3333-3333-3333-333333333333') $$,
  '22023',
  'Player not found.',
  'a player the caller blocked is not found'
);

select throws_ok(
  $$ select * from public.player_profile('44444444-4444-4444-4444-444444444444') $$,
  '22023',
  'Player not found.',
  'a player who blocked the caller is not found, with the same message'
);

select throws_ok(
  $$ select * from public.player_profile('99999999-9999-9999-9999-999999999999') $$,
  '22023',
  'Player not found.',
  'an unknown player is not found, with the same message as a block'
);

select throws_ok(
  $$ select * from public.player_profile(null) $$,
  '22023',
  'Player not found.',
  'a null id is not found'
);

select throws_ok(
  $$ select * from public.player_profile('55555555-5555-5555-5555-555555555555') $$,
  '22023',
  'Player not found.',
  'a player who has not finished sign-up is not found'
);

select throws_ok(
  $$ select * from public.player_profile('66666666-6666-6666-6666-666666666666') $$,
  '22023',
  'Player not found.',
  'a profile without a username is not found'
);

-- ---------------------------------------------------------------
-- The blocked player and the blocker cannot open Alice's profile either
-- ---------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}', true);

select throws_ok(
  $$ select * from public.player_profile('11111111-1111-1111-1111-111111111111') $$,
  '22023',
  'Player not found.',
  'the player Alice blocked cannot open Alice''s profile'
);

select set_config('request.jwt.claims',
  '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}', true);

select throws_ok(
  $$ select * from public.player_profile('11111111-1111-1111-1111-111111111111') $$,
  '22023',
  'Player not found.',
  'the player who blocked Alice cannot open Alice''s profile'
);

select is(
  (select count(*)::int from public.player_profile('22222222-2222-2222-2222-222222222222')),
  1,
  'a block between two other players does not hide anyone else'
);

-- ---------------------------------------------------------------
-- Unblocking makes the profile visible again
-- ---------------------------------------------------------------
reset role;
delete from public.blocks
 where blocker_id = '11111111-1111-1111-1111-111111111111'
   and blocked_id = '33333333-3333-3333-3333-333333333333';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select is(
  (select count(*)::int from public.player_profile('33333333-3333-3333-3333-333333333333')),
  1,
  'after an unblock the profile can be opened again'
);

-- ---------------------------------------------------------------
-- Signed out and anon
-- ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);

select throws_ok(
  $$ select * from public.player_profile('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'Not signed in.',
  'a request with no user id is rejected'
);

set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$ select * from public.player_profile('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'permission denied for function player_profile',
  'anon cannot call player_profile'
);

select * from finish();
rollback;
