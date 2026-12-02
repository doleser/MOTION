-- pgTAP tests for check_out_if_away: inside 150 m the visit stays, outside
-- it closes, and no open visit is an error. The coordinate is not stored.
-- Rows are set up as postgres because clients cannot write check_ins.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'carol@test.local');

-- Azimuth 0 is north. 200 m is past the 150 m radius.
select set_config('test.far_lat', (
  select extensions.st_y(extensions.st_project(location, 200, 0)::extensions.geometry)::text
    from public.courts where name = 'Denny Courts'), false);
select set_config('test.far_lng', (
  select extensions.st_x(extensions.st_project(location, 200, 0)::extensions.geometry)::text
    from public.courts where name = 'Denny Courts'), false);
select set_config('test.denny_lat', (
  select extensions.st_y(location::extensions.geometry)::text
    from public.courts where name = 'Denny Courts'), false);
select set_config('test.denny_lng', (
  select extensions.st_x(location::extensions.geometry)::text
    from public.courts where name = 'Denny Courts'), false);

-- Alice is at Denny with time left. Carol's visit expired and was never closed.
insert into public.check_ins (user_id, court_id, checked_in_at, expires_at) values
  ('11111111-1111-1111-1111-111111111111',
   (select court_id from public.courts where name = 'Denny Courts'),
   now() - interval '1 hour', now() + interval '2 hours'),
  ('33333333-3333-3333-3333-333333333333',
   (select court_id from public.courts where name = 'Denny Courts'),
   now() - interval '4 hours', now() - interval '1 hour');

select set_config(
  'test.alice_expires',
  (select expires_at::text from public.check_ins
    where user_id = '11111111-1111-1111-1111-111111111111'),
  true);

select ok(
  has_function_privilege(
    'authenticated',
    'public.check_out_if_away(double precision, double precision)',
    'execute')
  and not has_function_privilege(
    'anon',
    'public.check_out_if_away(double precision, double precision)',
    'execute'),
  'only a signed-in player can call check_out_if_away'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);

select throws_ok(
  $$ select public.check_out_if_away(
       current_setting('test.denny_lat')::double precision,
       current_setting('test.denny_lng')::double precision) $$,
  '42501',
  'Not signed in.',
  'a call with no signed-in user is rejected'
);

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config(
  'request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}',
  true);

select is(
  public.check_out_if_away(
    current_setting('test.denny_lat')::double precision,
    current_setting('test.denny_lng')::double precision),
  'here',
  'a reading at the court stays checked in'
);

select is(
  (select expires_at::text from public.check_ins
    where user_id = '11111111-1111-1111-1111-111111111111'),
  current_setting('test.alice_expires'),
  'staying does not change expires_at'
);

select ok(
  (select checked_out_at is null from public.check_ins
    where user_id = '11111111-1111-1111-1111-111111111111'),
  'staying leaves the visit open'
);

select is(
  public.check_out_if_away(
    current_setting('test.far_lat')::double precision,
    current_setting('test.far_lng')::double precision),
  'checked_out',
  'a reading about 200 m from the court checks the player out'
);

select ok(
  (select checked_out_at is not null from public.check_ins
    where user_id = '11111111-1111-1111-1111-111111111111'),
  'the far reading sets checked_out_at'
);

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select set_config(
  'request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}',
  true);

select throws_ok(
  $$ select public.check_out_if_away(
       current_setting('test.denny_lat')::double precision,
       current_setting('test.denny_lng')::double precision) $$,
  '22023',
  'Not checked in.',
  'no open visit is rejected'
);

select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select set_config(
  'request.jwt.claims',
  '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}',
  true);

select throws_ok(
  $$ select public.check_out_if_away(
       current_setting('test.denny_lat')::double precision,
       current_setting('test.denny_lng')::double precision) $$,
  '22023',
  'Not checked in.',
  'an expired visit is not an open visit'
);

select is(
  (select checked_out_at is null from public.check_ins
    where user_id = '33333333-3333-3333-3333-333333333333'),
  true,
  'the expired visit is left for the minute sweep'
);

select * from finish();
rollback;
