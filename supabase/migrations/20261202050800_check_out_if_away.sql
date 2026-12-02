-- =========================================================
-- check_out_if_away
-- =========================================================
-- Closes the caller's open visit when a fresh reading is outside 150 m.
-- A reading inside that radius leaves the visit and its expiry unchanged.
-- The coordinate is not stored. An expired row that was never closed is not
-- an open visit here: the minute sweep closes those at expires_at.

create function public.check_out_if_away(p_lat double precision, p_lng double precision)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_id    bigint;
  v_here  boolean;
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Location is required.' using errcode = '22023';
  end if;

  -- 150 m is inclusive, same as check_in. Lock the visit so a manual
  -- check-out can't land between the read and the update.
  select ci.check_in_id,
         extensions.st_dwithin(
           c.location,
           extensions.st_point(p_lng, p_lat)::extensions.geography,
           150)
    into v_id, v_here
    from public.check_ins ci
    join public.courts c on c.court_id = ci.court_id
   where ci.user_id = v_uid
     and ci.checked_out_at is null
     and ci.expires_at > now()
   for update of ci;

  if not found then
    raise exception 'Not checked in.' using errcode = '22023';
  end if;

  if v_here is true then
    return 'here';
  end if;

  update public.check_ins
     set checked_out_at = now()
   where check_in_id = v_id;

  return 'checked_out';
end;
$$;

revoke execute on function public.check_out_if_away(double precision, double precision)
  from public, anon;
grant execute on function public.check_out_if_away(double precision, double precision)
  to authenticated;
