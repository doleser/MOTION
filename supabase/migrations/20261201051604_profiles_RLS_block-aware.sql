create schema if not exists private;

create or replace function private.profile_visible_to(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_profile_id = (select auth.uid())
      or not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_profile_id)
           or (b.blocker_id = p_profile_id and b.blocked_id = (select auth.uid()))
      );
$$;

revoke all on function private.profile_visible_to(uuid) from public, anon;
grant execute on function private.profile_visible_to(uuid) to authenticated;

drop policy if exists "Profiles are readable by signed-in users"
  on public.profiles;

create policy "Profiles are readable unless blocked"
  on public.profiles
  for select
  to authenticated
  using ((select private.profile_visible_to(user_id)));