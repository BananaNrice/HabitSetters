-- Lets the RevenueCat webhook (supabase/functions/revenuecat-webhook) save a member's paid dates.
-- Only the server's secret key can call it; members and anonymous callers cannot.
create function public.apply_store_membership(member uuid, starts date, ends date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  first_day date;
begin
  if not exists (select 1 from public.profiles where id = member) then
    return 'no_profile';
  end if;

  -- Keep the earliest start, so a renewal doesn't move it forward.
  select least(m.starts_on, starts) into first_day from public.memberships m where m.user_id = member;
  first_day := coalesce(first_day, starts);

  -- Refunded or expired on the day it started: no access left.
  if ends <= first_day then
    delete from public.memberships where user_id = member;
    return 'removed';
  end if;

  insert into public.memberships (user_id, starts_on, ends_on) values (member, first_day, ends)
  on conflict (user_id) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on;
  return 'saved';
end
$$;

revoke execute on function public.apply_store_membership(uuid, date, date) from public, anon, authenticated;
grant execute on function public.apply_store_membership(uuid, date, date) to service_role;
