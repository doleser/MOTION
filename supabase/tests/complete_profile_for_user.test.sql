-- pgTAP tests for complete_profile_for_user, the service_role twin of complete_profile that
-- the create-account Edge Function calls: starting elo per level (and that it matches
-- complete_profile), the real name rules, once-only, and who may call it.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

-- 1-4: one user per level through the function under test. 5-8: the same levels through
-- complete_profile, to compare. 9-11: failure cases and the service_role call.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'u1@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'u2@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'u3@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'u4@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'p1@test.local'),
  ('66666666-6666-6666-6666-666666666666', 'p2@test.local'),
  ('77777777-7777-7777-7777-777777777777', 'p3@test.local'),
  ('88888888-8888-8888-8888-888888888888', 'p4@test.local'),
  ('99999999-9999-9999-9999-999999999999', 'e1@test.local'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'e2@test.local'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'e3@test.local');

-- ---------------------------------------------------------
-- Starting elo for each level
-- ---------------------------------------------------------
-- The name has extra spaces on purpose: the function trims them.
select is(
  (public.complete_profile_for_user(
     p_user_id   => '11111111-1111-1111-1111-111111111111',
     p_username  => 'U_beginner',
     p_level     => 'beginner',
     p_position  => 'Guard',
     p_height_cm => 183,
     p_tags      => array['shooter', 'defender'],
     p_real_name => '  Alice Lee  '
  )).elo,
  400,
  'beginner starts at 400'
);

select is(
  (public.complete_profile_for_user(
     p_user_id   => '22222222-2222-2222-2222-222222222222',
     p_username  => 'U_intermediate',
     p_level     => 'intermediate',
     p_real_name => 'D''Angelo Nguyễn-Ruiz'
  )).elo,
  800,
  'intermediate starts at 800'
);

select is(
  (public.complete_profile_for_user(
     p_user_id   => '33333333-3333-3333-3333-333333333333',
     p_username  => 'U_advanced',
     p_level     => 'advanced',
     p_real_name => 'Cara Smith'
  )).elo,
  1200,
  'advanced starts at 1200'
);

select is(
  (public.complete_profile_for_user(
     p_user_id   => '44444444-4444-4444-4444-444444444444',
     p_username  => 'U_skipped',
     p_level     => 'skipped',
     p_real_name => 'Dev Patel'
  )).elo,
  800,
  'skipped starts at 800'
);

-- ---------------------------------------------------------
-- Same elo as complete_profile, level by level. This is the drift guard: the two
-- functions are meant to give identical results, so a change to one must change both.
-- ---------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated"}', true);
select is(
  (select elo from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  (public.complete_profile(p_username => 'P_beginner', p_level => 'beginner', p_real_name => 'P One')).elo,
  'beginner: same elo as complete_profile'
);

select set_config('request.jwt.claims',
  '{"sub": "66666666-6666-6666-6666-666666666666", "role": "authenticated"}', true);
select is(
  (select elo from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'),
  (public.complete_profile(p_username => 'P_intermediate', p_level => 'intermediate', p_real_name => 'P Two')).elo,
  'intermediate: same elo as complete_profile'
);

select set_config('request.jwt.claims',
  '{"sub": "77777777-7777-7777-7777-777777777777", "role": "authenticated"}', true);
select is(
  (select elo from public.profiles where user_id = '33333333-3333-3333-3333-333333333333'),
  (public.complete_profile(p_username => 'P_advanced', p_level => 'advanced', p_real_name => 'P Three')).elo,
  'advanced: same elo as complete_profile'
);

select set_config('request.jwt.claims',
  '{"sub": "88888888-8888-8888-8888-888888888888", "role": "authenticated"}', true);
select is(
  (select elo from public.profiles where user_id = '44444444-4444-4444-4444-444444444444'),
  (public.complete_profile(p_username => 'P_skipped', p_level => 'skipped', p_real_name => 'P Four')).elo,
  'skipped: same elo as complete_profile'
);

-- ---------------------------------------------------------
-- What was saved
-- ---------------------------------------------------------
select results_eq(
  $$ select username, real_name, position, height_cm, tags, onboarded_at is not null
       from public.profiles where user_id = '11111111-1111-1111-1111-111111111111' $$,
  $$ select 'U_beginner'::text, 'Alice Lee'::text, 'Guard'::text, 183, array['shooter', 'defender'], true $$,
  'the handle, the trimmed real name, the details, and onboarded_at are saved'
);

select is(
  (select real_name from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'),
  'D''Angelo Nguyễn-Ruiz',
  'a real name with an apostrophe, a hyphen, and accents is saved as typed'
);

select results_eq(
  $$ select position, height_cm, tags from public.profiles
      where user_id = '44444444-4444-4444-4444-444444444444' $$,
  $$ select null::text, null::integer, null::text[] $$,
  'details that were not given are saved as null'
);

-- ---------------------------------------------------------
-- Rejected calls (Erin, e1, stays unfinished through all of these)
-- ---------------------------------------------------------
select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '99999999-9999-9999-9999-999999999999',
       p_username => 'E_one', p_level => 'advanced') $$,
  '22023',
  'Real name is required.',
  'a missing real name is rejected'
);

select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '99999999-9999-9999-9999-999999999999',
       p_username => 'E_one', p_level => 'advanced', p_real_name => '   ') $$,
  '22023',
  'Real name is required.',
  'a blank real name is rejected'
);

select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '99999999-9999-9999-9999-999999999999',
       p_username => 'E_one', p_level => 'advanced', p_real_name => repeat('a', 51)) $$,
  '23514',
  'new row for relation "profiles" violates check constraint "profiles_real_name_check"',
  'a real name over 50 characters is rejected'
);

select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '99999999-9999-9999-9999-999999999999',
       p_username => null, p_level => 'advanced', p_real_name => 'Erin Evans') $$,
  '22023',
  'Username is required.',
  'a missing username is rejected'
);

select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '99999999-9999-9999-9999-999999999999',
       p_username => 'E_one', p_level => 'bogus', p_real_name => 'Erin Evans') $$,
  '22023',
  'Unknown level: bogus',
  'an unknown level is rejected'
);

select is(
  (select onboarded_at from public.profiles where user_id = '99999999-9999-9999-9999-999999999999'),
  null,
  'rejected calls leave the profile unfinished'
);

select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => '11111111-1111-1111-1111-111111111111',
       p_username => 'U_again', p_level => 'advanced', p_real_name => 'Alice Lee') $$,
  '55000',
  'Profile is already complete.',
  'a finished profile cannot be completed again'
);

-- ---------------------------------------------------------
-- Who may call it
-- ---------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
       p_username => 'E_three', p_level => 'advanced', p_real_name => 'Eve Three') $$,
  '42501',
  'permission denied for function complete_profile_for_user',
  'anon cannot call it'
);

set local role authenticated;
select throws_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
       p_username => 'E_three', p_level => 'advanced', p_real_name => 'Eve Three') $$,
  '42501',
  'permission denied for function complete_profile_for_user',
  'a signed-in client cannot call it (it could complete anyone''s profile)'
);

set local role service_role;
select lives_ok(
  $$ select public.complete_profile_for_user(
       p_user_id => 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
       p_username => 'E_three', p_level => 'advanced',
       p_real_name => repeat('a', 50)) $$,
  'service_role can call it, with a real name of exactly 50 characters'
);

select * from finish();
rollback;