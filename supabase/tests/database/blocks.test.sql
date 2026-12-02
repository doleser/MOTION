-- pgTAP tests for blocks: block_user, unblock_user, get_my_blocks, is_blocked_between,
-- the privacy rule on the blocks table, grants, and the table's constraints.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'cara@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'dana@test.local');

update public.profiles as p
   set username = v.username
  from (values
    ('11111111-1111-1111-1111-111111111111'::uuid, 'alice'),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'bob'),
    ('33333333-3333-3333-3333-333333333333'::uuid, 'cara'),
    ('44444444-4444-4444-4444-444444444444'::uuid, 'dana')
  ) as v(user_id, username)
 where p.user_id = v.user_id;

-- Alice blocked Bob two days ago and Cara yesterday. Dana blocked Alice.
insert into public.blocks (blocker_id, blocked_id, created_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', now() - interval '2 days'),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', now() - interval '1 day'),
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', now());

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- ---------------------------------------------------------------
-- Alice: reading, blocking, and the privacy rule
-- ---------------------------------------------------------------
select results_eq(
  $$ select user_id, username from public.get_my_blocks() $$,
  $$ values ('33333333-3333-3333-3333-333333333333'::uuid, 'cara'::text),
            ('22222222-2222-2222-2222-222222222222'::uuid, 'bob'::text) $$,
  'get_my_blocks lists the players the caller blocked, newest first, and not who blocked them'
);

select is(
  (select count(*)::int from public.blocks),
  2,
  'a player can read only the blocks they made'
);

select lives_ok(
  $$ select public.block_user('44444444-4444-4444-4444-444444444444') $$,
  'a player can block someone who blocked them'
);

select is(
  (select count(*)::int from public.blocks),
  3,
  'the new block is readable by the blocker'
);

select lives_ok(
  $$ select public.block_user('22222222-2222-2222-2222-222222222222') $$,
  'blocking someone twice is fine'
);

select is(
  (select count(*)::int from public.blocks),
  3,
  'blocking twice does not add a row'
);

select throws_ok(
  $$ select public.block_user('11111111-1111-1111-1111-111111111111') $$,
  '22023',
  'You cannot block yourself.',
  'a player cannot block themselves'
);

select throws_ok(
  $$ select public.block_user('99999999-9999-9999-9999-999999999999') $$,
  '22023',
  'Player not found.',
  'blocking an unknown player is rejected'
);

select throws_ok(
  $$ select public.block_user(null) $$,
  '22023',
  'Player not found.',
  'blocking a null id is rejected'
);

-- ---------------------------------------------------------------
-- Bob was blocked by Alice and never learns it. Dana blocked Alice and Alice
-- blocked Dana back: each sees only the block they made.
-- ---------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

select is_empty(
  $$ select * from public.blocks $$,
  'a blocked player cannot read the block against them'
);

select is_empty(
  $$ select * from public.get_my_blocks() $$,
  'a blocked player gets no rows from get_my_blocks'
);

select set_config('request.jwt.claims',
  '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}', true);

select results_eq(
  $$ select blocked_id from public.blocks $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid) $$,
  'a player reads the block they made, not the one made against them'
);

-- ---------------------------------------------------------------
-- Alice: unblocking, and writes that bypass the functions
-- ---------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select lives_ok(
  $$ select public.unblock_user('22222222-2222-2222-2222-222222222222') $$,
  'a player can unblock someone they blocked'
);

select is_empty(
  $$ select * from public.blocks where blocked_id = '22222222-2222-2222-2222-222222222222' $$,
  'the unblocked player is no longer blocked'
);

select lives_ok(
  $$ select public.unblock_user('22222222-2222-2222-2222-222222222222') $$,
  'unblocking someone who is not blocked does nothing'
);

select throws_ok(
  $$ insert into public.blocks (blocker_id, blocked_id)
     values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'permission denied for table blocks',
  'a client cannot insert into blocks directly'
);

select throws_ok(
  $$ update public.blocks set created_at = now() $$,
  '42501',
  'permission denied for table blocks',
  'a client cannot update blocks directly'
);

select throws_ok(
  $$ delete from public.blocks $$,
  '42501',
  'permission denied for table blocks',
  'a client cannot delete from blocks directly'
);

-- Alice blocked Dana above. Unblocking her must not remove Dana's block against Alice.
select lives_ok(
  $$ select public.unblock_user('44444444-4444-4444-4444-444444444444') $$,
  'a player can unblock someone who also blocked them'
);

reset role;

select ok(
  exists (
    select 1 from public.blocks
     where blocker_id = '44444444-4444-4444-4444-444444444444'
       and blocked_id = '11111111-1111-1111-1111-111111111111'
  ),
  'unblocking removes only the caller''s own block'
);

select ok(
  not exists (
    select 1 from public.blocks
     where blocker_id = '11111111-1111-1111-1111-111111111111'
       and blocked_id = '44444444-4444-4444-4444-444444444444'
  ),
  'the caller''s block of that player is gone'
);

-- ---------------------------------------------------------------
-- is_blocked_between answers for either direction (checked as the table owner,
-- with the caller set by the JWT claims, because clients cannot call it).
-- ---------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select ok(
  public.is_blocked_between('44444444-4444-4444-4444-444444444444'),
  'is_blocked_between is true for a player who blocked the caller'
);

select ok(
  public.is_blocked_between('33333333-3333-3333-3333-333333333333'),
  'is_blocked_between is true for a player the caller blocked'
);

select ok(
  not public.is_blocked_between('22222222-2222-2222-2222-222222222222'),
  'is_blocked_between is false when nobody blocked'
);

-- ---------------------------------------------------------------
-- Signed out, anon, and the helper that clients must not call
-- ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);

select throws_ok(
  $$ select public.block_user('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'Not signed in.',
  'block_user rejects a request with no user id'
);

select throws_ok(
  $$ select public.unblock_user('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'Not signed in.',
  'unblock_user rejects a request with no user id'
);

-- get_my_blocks does not raise without a user id: it matches no rows, so nothing leaks.
select is_empty(
  $$ select * from public.get_my_blocks() $$,
  'get_my_blocks returns no rows for a request with no user id'
);

select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select throws_ok(
  $$ select public.is_blocked_between('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'permission denied for function is_blocked_between',
  'a signed-in client cannot call is_blocked_between'
);

set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$ select public.block_user('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'permission denied for function block_user',
  'anon cannot call block_user'
);

select throws_ok(
  $$ select public.unblock_user('22222222-2222-2222-2222-222222222222') $$,
  '42501',
  'permission denied for function unblock_user',
  'anon cannot call unblock_user'
);

select throws_ok(
  $$ select * from public.get_my_blocks() $$,
  '42501',
  'permission denied for function get_my_blocks',
  'anon cannot call get_my_blocks'
);

-- ---------------------------------------------------------------
-- Table rules (as the table owner)
-- ---------------------------------------------------------------
reset role;

select throws_ok(
  $$ insert into public.blocks (blocker_id, blocked_id)
     values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111') $$,
  '23514',
  'new row for relation "blocks" violates check constraint "blocks_not_self"',
  'a block row cannot point at its own player'
);

delete from auth.users where id = '33333333-3333-3333-3333-333333333333';

select is_empty(
  $$ select * from public.blocks where '33333333-3333-3333-3333-333333333333' in (blocker_id, blocked_id) $$,
  'deleting an account deletes the blocks it is part of'
);

select * from finish();
rollback;
