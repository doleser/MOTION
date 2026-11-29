-- pgTAP tests for confirm_still_here, the answer to the "Still here?" prompt:
-- yes keeps a visit open for another 3 hours, no checks the player out, and
-- nobody can answer for another player or for a visit that is already over.
-- Check-in rows are set up as postgres because clients cannot write them.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@test.local'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@test.local'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@test.local'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dave@test.local'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@test.local');

-- now() is fixed inside a transaction, so every time below is exact.
-- Alice and Bob have open visits at Denny with time left. Alice has 30 minutes,
-- so a yes visibly pushes her expiry out to 3 hours from now.
-- Carol and Erin each have a visit that expired an hour ago and was never closed
-- (the minute-by-minute sweep has not reached them yet). Dave's visit is closed.
insert into public.check_ins (user_id, court_id, checked_in_at, expires_at, checked_out_at)
select u.user_id, (select court_id from public.courts where name = 'Denny Courts'),
       u.checked_in_at, u.expires_at, u.checked_out_at
  from (values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, now() - interval '1 hour',  now() + interval '30 minutes', null::timestamptz),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, now() - interval '1 hour',  now() + interval '1 hour',     null),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, now() - interval '4 hours', now() - interval '1 hour',     null),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, now() - interval '2 hours', now() + interval '1 hour',     now() - interval '30 minutes'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid, now() - interval '4 hours', now() - interval '1 hour',     null)
  ) as u (user_id, checked_in_at, expires_at, checked_out_at);

select set_config(
  'test.alice_visit',
  (select check_in_id::text FROM public.check_ins
   WHERE user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  true
);

select set_config(
  'test.bob_visit',
  (select check_in_id::text FROM public.check_ins
   WHERE user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  true
);

select set_config(
  'test.carol_visit',
  (select check_in_id::text FROM public.check_ins
   WHERE user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  true
);

select set_config(
  'test.dave_visit',
  (select check_in_id::text FROM public.check_ins
   WHERE user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  true
);

select set_config(
  'test.erin_visit',
  (select check_in_id::text FROM public.check_ins
   WHERE user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'),
  true
);

-- (five set_config calls save each visit's id as test.alice_visit, test.bob_visit,
--  test.carol_visit, test.dave_visit, test.erin_visit before set role)

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);

-- Not signed in
select throws_ok($$ select public.confirm_still_here(current_setting('test.alice_visit')::bigint, true) $$,
  '42501', 'Not signed in.', 'a call with no signed-in user is rejected');

-- Alice is signed in
select set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  true
);

select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);

-- Alice answers yes
select is((select expires_at from public.confirm_still_here(current_setting('test.alice_visit')::bigint, true)),
  now() + interval '3 hours', 'yes sets the expiry to 3 hours from now');
select is((select checked_out_at from public.check_ins where check_in_id = current_setting('test.alice_visit')::bigint),
  null::timestamptz, 'yes leaves the visit open');
select is((select count(*)::integer from public.check_ins where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  1, 'yes extends the same visit and does not add another');

-- Alice cannot answer for Bob
select throws_ok($$ select public.confirm_still_here(current_setting('test.bob_visit')::bigint, false) $$,
  '22023', 'Not checked in.', 'a player cannot check someone else out');
select is((select checked_out_at from public.check_ins where check_in_id = current_setting('test.bob_visit')::bigint),
  null::timestamptz, 'the rejected answer left the other player''s visit open');

-- Bob is signed in
select set_config(
  'request.jwt.claim.sub',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  true
);

select set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}',
  true
);

-- Bob answers no
select is((select checked_out_at from public.confirm_still_here(current_setting('test.bob_visit')::bigint, false)),
  now(), 'no checks the player out at the current time');

-- Carol is signed in
select set_config(
  'request.jwt.claim.sub',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  true
);

select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}',
  true
);

-- Visits that are already over
select ok((select checked_out_at = now() - interval '1 hour'
             from public.confirm_still_here(
               current_setting('test.carol_visit')::bigint, false
             )),
  'no on an expired visit closes it at its expiry time, not now');
select throws_ok($$ select public.confirm_still_here(current_setting('test.erin_visit')::bigint, true) $$,
  '22023', 'Not checked in.', 'yes on an expired visit is rejected');
select throws_ok($$ select public.confirm_still_here(current_setting('test.dave_visit')::bigint, true) $$,
  '22023', 'Not checked in.', 'yes on a closed visit is rejected');
select throws_ok($$ select public.confirm_still_here(current_setting('test.dave_visit')::bigint, false) $$,
  '22023', 'Not checked in.', 'no on a closed visit is rejected');

-- No such visit
select throws_ok($$ select public.confirm_still_here(-1, true) $$,
  '22023', 'Not checked in.', 'an id that matches no visit is rejected');

select * from finish();
rollback;