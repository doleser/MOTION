-- =========================================================
-- challenge Elo gap
-- =========================================================
-- Ranked challenges whose ratings differ by 150 or more are rejected.
-- Casual challenges remain available regardless of Elo.

-- Challenge eligibility apart from ranked Elo. The Elo rule needs the selected
-- ranked/casual mode, so it is enforced by the insert trigger below.
create or replace function public.require_challengeable_player(p_uid uuid, p_opponent_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_opponent_id = p_uid then
    raise exception 'You can''t challenge yourself.' using errcode = '22023';
  end if;

  if not exists (
       select 1 from public.profiles
        where user_id = p_opponent_id
          and onboarded_at is not null
     )
     or public.blocked_pair(p_uid, p_opponent_id)
  then
    raise exception 'Player not found.' using errcode = '22023';
  end if;

end;
$$;

-- The create RPC locks both profiles before inserting. This trigger is the
-- final backstop for privileged/import paths that insert into challenges.
create or replace function public.enforce_challenge_elo_gap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenger_elo integer;
  v_opponent_elo   integer;
begin
  select elo into v_challenger_elo
    from public.profiles
   where user_id = new.challenger_id;
  select elo into v_opponent_elo
    from public.profiles
   where user_id = new.opponent_id;

  if new.ranked and abs(v_challenger_elo - v_opponent_elo) >= 150 then
    raise exception 'Ranked challenges require players to be within 150 Elo points.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists challenges_elo_gap on public.challenges;
create trigger challenges_elo_gap
  before insert on public.challenges
  for each row execute function public.enforce_challenge_elo_gap();

revoke all on function public.require_challengeable_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.enforce_challenge_elo_gap() from public, anon, authenticated;
