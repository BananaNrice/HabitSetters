-- Hide test and App Review accounts from members.
--
-- The App Review Member and App Review Coach accounts (for Apple's reviewers) have access, so they
-- showed up in every member's list of people to chat with. A hidden profile keeps working (Apple can
-- still sign in and test), but members no longer see it in that list.
--
-- Only the database owner sets it, by hand in the SQL editor, for example:
--   update public.profiles set hidden = true where id = '<the review account id>';
-- Members can't change it: profiles only grants updates on named columns, and this isn't one of them.

alter table public.profiles add column hidden boolean not null default false;

create or replace function public.community_members()
returns table (id uuid, display_name text, is_coach boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select p.id, p.display_name, (p.role = 'coach')
    from public.profiles p
    where p.id <> auth.uid()
      and not p.hidden
      and not public.blocked_either_way(auth.uid(), p.id)
      and (
        p.role = 'coach'
        or exists (select 1 from public.memberships m
                   where m.user_id = p.id and current_date >= m.starts_on and current_date < m.ends_on)
      )
    order by (p.role = 'coach'), lower(p.display_name);
end;
$$;
