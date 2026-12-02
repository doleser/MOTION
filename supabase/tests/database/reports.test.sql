-- pgTAP tests for reports and report_user: what a report stores, the reason and 24 hour
-- rules, that blocks do not get in the way, that no client can read reports, grants,
-- and the table's constraints.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'cara@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'dana@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'erin@test.local'),
  ('66666666-6666-6666-6666-666666666666', 'finn@test.local'),
  ('77777777-7777-7777-7777-777777777777', 'gina@test.local');

-- Alice blocked Cara. Dana blocked Alice. Reporting must work in both cases.
insert into public.blocks (blocker_id, blocked_id) values
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111');

-- Alice reported Finn 25 hours ago (outside the window) and Gina 23 hours ago (inside it).
insert into public.reports (reporter_id, reported_id, reason, created_at) values
  ('11111111-1111-1111-1111-111111111111', '66666666-6666-6666-6666-666666666666', 'old report', now() - interval '25 hours'),
  ('11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777777', 'recent report', now() - interval '23 hours');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- ---------------------------------------------------------------
-- Filing reports
-- ---------------------------------------------------------------
select lives_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', E'  Harassing me in chat\n  ') $$,
  'a player can report another player'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', 'Again') $$,
  '22023',
  'Already reported.',
  'the same player cannot report the same other player twice within 24 hours'
);

select lives_ok(
  $$ select public.report_user('66666666-6666-6666-6666-666666666666', 'New problem') $$,
  'a report from more than 24 hours ago does not stop a new one'
);

select throws_ok(
  $$ select public.report_user('77777777-7777-7777-7777-777777777777', 'Again') $$,
  '22023',
  'Already reported.',
  'a report from less than 24 hours ago stops a new one'
);

select lives_ok(
  $$ select public.report_user('33333333-3333-3333-3333-333333333333', 'Cheated in a ranked game') $$,
  'a player can report someone they blocked'
);

select lives_ok(
  $$ select public.report_user('44444444-4444-4444-4444-444444444444', 'Rude before they blocked me') $$,
  'a player can report someone who blocked them'
);

select lives_ok(
  $$ select public.report_user('55555555-5555-5555-5555-555555555555', repeat('a', 500)) $$,
  'a reason of exactly 500 characters is accepted'
);

-- ---------------------------------------------------------------
-- Rejected reports
-- ---------------------------------------------------------------
select throws_ok(
  $$ select public.report_user('11111111-1111-1111-1111-111111111111', 'Myself') $$,
  '22023',
  'You cannot report yourself.',
  'a player cannot report themselves'
);

select throws_ok(
  $$ select public.report_user('99999999-9999-9999-9999-999999999999', 'Nobody') $$,
  '22023',
  'Player not found.',
  'reporting an unknown player is rejected'
);

select throws_ok(
  $$ select public.report_user(null, 'Nobody') $$,
  '22023',
  'Player not found.',
  'reporting a null id is rejected'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', '') $$,
  '22023',
  'Reason is required.',
  'an empty reason is rejected'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', '   ') $$,
  '22023',
  'Reason is required.',
  'a reason of only spaces is rejected'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', E' \t\r\n ') $$,
  '22023',
  'Reason is required.',
  'a reason of only tabs and line breaks is rejected'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', null) $$,
  '22023',
  'Reason is required.',
  'a null reason is rejected'
);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', repeat('a', 501)) $$,
  '22023',
  'Reason is too long.',
  'a reason of 501 characters is rejected'
);

-- ---------------------------------------------------------------
-- Another reporter, and the privacy rule
-- ---------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}', true);

select lives_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', 'Also harassing me') $$,
  'two players can report the same player'
);

select throws_ok(
  $$ select * from public.reports $$,
  '42501',
  'permission denied for table reports',
  'a reporter cannot read reports, not even their own'
);

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Direct') $$,
  '42501',
  'permission denied for table reports',
  'a client cannot insert into reports directly'
);

select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

select throws_ok(
  $$ select * from public.reports $$,
  '42501',
  'permission denied for table reports',
  'the reported player cannot read reports about them'
);

select throws_ok(
  $$ update public.reports set reason = 'changed' $$,
  '42501',
  'permission denied for table reports',
  'a client cannot update reports'
);

select throws_ok(
  $$ delete from public.reports $$,
  '42501',
  'permission denied for table reports',
  'a client cannot delete reports'
);

-- ---------------------------------------------------------------
-- What was stored (as the table owner, who can read reports)
-- ---------------------------------------------------------------
reset role;

select results_eq(
  $$ select reporter_id, reported_id, reason from public.reports
      where reporter_id = '11111111-1111-1111-1111-111111111111'
        and reported_id = '22222222-2222-2222-2222-222222222222' $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid,
             '22222222-2222-2222-2222-222222222222'::uuid,
             'Harassing me in chat'::text) $$,
  'the report is stored with the reason trimmed'
);

select is(
  (select count(*)::int from public.reports where reported_id = '22222222-2222-2222-2222-222222222222'),
  2,
  'both reports about the same player are kept'
);

select is(
  (select length(reason) from public.reports where reported_id = '55555555-5555-5555-5555-555555555555'),
  500,
  'a 500 character reason is stored in full'
);

select is(
  (select count(*)::int from public.reports),
  8,
  'rejected reports are not stored (2 older rows + 6 accepted reports)'
);

select is_empty(
  $$ select * from public.blocks
      where blocker_id = '11111111-1111-1111-1111-111111111111'
        and blocked_id = '22222222-2222-2222-2222-222222222222' $$,
  'reporting does not block the reported player'
);

-- ---------------------------------------------------------------
-- Signed out and anon
-- ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', 'No user') $$,
  '42501',
  'Not signed in.',
  'a request with no user id is rejected'
);

set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$ select public.report_user('22222222-2222-2222-2222-222222222222', 'Anon') $$,
  '42501',
  'permission denied for function report_user',
  'anon cannot call report_user'
);

select throws_ok(
  $$ select * from public.reports $$,
  '42501',
  'permission denied for table reports',
  'anon cannot read reports'
);

-- ---------------------------------------------------------------
-- Table rules (as the table owner)
-- ---------------------------------------------------------------
reset role;

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Self') $$,
  '23514',
  'new row for relation "reports" violates check constraint "reports_not_self"',
  'a report row cannot point at its own player'
);

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', ' padded ') $$,
  '23514',
  'new row for relation "reports" violates check constraint "reports_reason_length"',
  'the table refuses a reason that is not trimmed'
);

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', E'\nline break first') $$,
  '23514',
  'new row for relation "reports" violates check constraint "reports_reason_length"',
  'the table refuses a reason that starts with a line break'
);

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '') $$,
  '23514',
  'new row for relation "reports" violates check constraint "reports_reason_length"',
  'the table refuses an empty reason'
);

select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason)
     values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', repeat('a', 501)) $$,
  '23514',
  'new row for relation "reports" violates check constraint "reports_reason_length"',
  'the table refuses a reason over 500 characters'
);

delete from auth.users where id = '22222222-2222-2222-2222-222222222222';

select is_empty(
  $$ select * from public.reports where reported_id = '22222222-2222-2222-2222-222222222222' $$,
  'deleting the reported account deletes the reports about it'
);

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is_empty(
  $$ select * from public.reports where reporter_id = '11111111-1111-1111-1111-111111111111' $$,
  'deleting the reporter account deletes the reports it filed'
);

select * from finish();
rollback;
