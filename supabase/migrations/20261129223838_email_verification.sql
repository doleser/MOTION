-- =========================================================
-- email_exists
-- =========================================================
-- True if an account already uses this email, ignoring case. security definer because
-- auth.users isn't readable by clients. Only the Edge Functions (service_role) may call
-- it: exposing it to anon/authenticated would let anyone probe which emails have accounts.
create function public.email_exists(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users where lower(email) = lower(p_email)
  );
$$;

-- Supabase grants new public functions to anon/authenticated by default, so revoke all three.
revoke execute on function public.email_exists(text) from public, anon, authenticated;
grant execute on function public.email_exists(text) to service_role;


-- =========================================================
-- rate limiting
-- =========================================================
-- One row per allowed call. Written only by take_rate_limit; no client access at all
-- (RLS on, no policies, grants revoked).
create table public.rate_limit_hits (
  hit_id bigint generated always as identity primary key,
  -- e.g. 'check-email:203.0.113.7'
  bucket text   not null,
  hit_at timestamptz not null default now()
);

create index rate_limit_hits_bucket_idx on public.rate_limit_hits (bucket, hit_at);

alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from anon, authenticated;

-- Records one hit and returns true, or returns false if the bucket already has p_limit
-- hits inside the window. The advisory lock serializes calls for the same bucket so two
-- simultaneous requests can't both slip under the limit. Expired rows of this bucket are
-- deleted here, so the table needs no cleanup job.
create function public.take_rate_limit(p_bucket text, p_limit integer, p_window interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_bucket));

  delete from public.rate_limit_hits
   where bucket = p_bucket
     and hit_at < now() - p_window;

  if (select count(*) from public.rate_limit_hits where bucket = p_bucket) >= p_limit then
    return false;
  end if;

  insert into public.rate_limit_hits (bucket) values (p_bucket);
  return true;
end;
$$;

revoke execute on function public.take_rate_limit(text, integer, interval)
  from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, integer, interval) to service_role;


-- =========================================================
-- complete_profile_for_user
-- =========================================================
-- Same rules as complete_profile (migration 20261111001825), but takes the user id as an
-- argument. With email verification on, sign-up returns no session, so auth.uid() is
-- NULL and the original can't run. Only the create-account Edge Function (service_role)
-- calls this, right after creating the user.
--
-- KEEP IN STEP with complete_profile: the starting elo per level, the real name rules,
-- and the errors. supabase/tests/database/complete_profile_for_user.test.sql compares the
-- two for every level, so a change to one without the other fails the test.
--
-- Errors match complete_profile: 22023 bad level, missing username, or missing real name;
-- 23514 bad username format, a real name over 50 characters (or a blank position / empty
-- tag list); 23505 username taken; 55000 profile already complete.
create function public.complete_profile_for_user(
  p_user_id       uuid,
  p_username      text,
  p_level         text,
  p_position      text    default null,
  p_height_cm     integer default null,
  p_tags          text[]  default null,
  p_home_court_id bigint  default null,
  p_real_name     text    default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elo       integer;
  v_real_name text;
  v_profile   public.profiles;
begin
  if p_username is null then
    raise exception 'Username is required.' using errcode = '22023';
  end if;

  -- Trim surrounding spaces; a blank name counts as missing. profiles_real_name_required
  -- refuses a finished profile without one, so this gives the clear error first.
  v_real_name := nullif(btrim(p_real_name), '');
  if v_real_name is null then
    raise exception 'Real name is required.' using errcode = '22023';
  end if;

  -- Keep these numbers in step with complete_profile.
  v_elo := case p_level
    when 'beginner'     then 400
    when 'intermediate' then 800
    when 'advanced'     then 1200
    when 'skipped'      then 800
  end;
  if v_elo is null then
    raise exception 'Unknown level: %', p_level using errcode = '22023';
  end if;

  update public.profiles
     set username      = p_username,
         real_name     = v_real_name,
         position      = p_position,
         height_cm     = p_height_cm,
         tags          = p_tags,
         home_court_id = p_home_court_id,
         elo           = v_elo,
         onboarded_at  = now()
   where user_id = p_user_id
     and onboarded_at is null
  returning * into v_profile;

  if not found then
    raise exception 'Profile is already complete.' using errcode = '55000';
  end if;

  return v_profile;
end;
$$;

revoke execute on function public.complete_profile_for_user(uuid, text, text, text, integer, text[], bigint, text)
  from public, anon, authenticated;
grant execute on function public.complete_profile_for_user(uuid, text, text, text, integer, text[], bigint, text)
  to service_role;