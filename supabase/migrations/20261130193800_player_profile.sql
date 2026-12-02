-- =========================================================
-- player_profile
-- =========================================================
-- Another player's profile, for the Player Profile screen. It replaces the direct read
-- of the profiles table in players.ts (getPlayerProfile), which could not check blocks.
--
-- Blocks: if either player has blocked the other, the profile is 'Player not found.',
-- the same as an unknown player or one who has not finished sign-up. A blocked player
-- therefore cannot open the blocker's profile from an old link or list through the app,
-- and cannot tell a block from a missing profile here. RLS lets a player read only the
-- blocks they made, so this function is security definer and does not say which side
-- blocked the other.
--
-- KNOWN GAP: this does not change the profiles table. Its select policy is still
-- "using (true)" (see the TODO in the init migration), so a hand-written query can read
-- any profile, and that would show a block-hidden profile. The same is true of
-- player_record and of check_ins. Closing it needs a block-aware RLS policy, and a
-- policy runs as the caller, so the helper it calls must be callable by clients without
-- letting them ask "did X block me?" (for example, in a schema the API does not expose).
-- That changes existing policies, so it is a separate migration.
--
-- The same players are left out as in search_players: unfinished sign-ups (no
-- onboarded_at, username, or real_name). The caller's own profile is allowed; no block
-- can exist between a player and themselves.
--
-- Errors follow errors.ts:
--   not signed in -> errcode 42501, 'Not signed in.'
--   22023 'Player not found.' -> player_not_found
-- The player's record comes from player_record (records.ts), not from here.

create or replace function public.player_profile(p_user_id uuid)
returns table (
  user_id uuid,
  real_name text,
  username text,
  elo integer,
  open_to_challenges boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  return query
  select p.user_id, p.real_name, p.username, p.elo, p.open_to_challenges
    from public.profiles p
   where p.user_id = p_user_id
     and p.onboarded_at is not null
     and p.username is not null
     and p.real_name is not null
     and not exists (
       select 1
         from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.user_id)
           or (b.blocker_id = p.user_id and b.blocked_id = v_uid)
     );

  -- FOUND is true after RETURN QUERY only if it returned a row.
  if not found then
    raise exception 'Player not found.' using errcode = '22023';
  end if;
end;
$$;

-- A new function is executable by PUBLIC (and Supabase also grants anon).
revoke execute on function public.player_profile(uuid) from public, anon;
grant execute on function public.player_profile(uuid) to authenticated;
