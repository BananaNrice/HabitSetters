-- Member access: Coach Cher gives a membership to someone who paid her directly (on her website),
-- for the TestFlight launch. The App Store version (in-app purchase through RevenueCat) turns this off.
--
-- One server switch, public.app_switches 'manual_memberships'. Turn it off with:
--   update public.app_switches set enabled = false where name = 'manual_memberships';
-- Off blocks giving, extending and ending. Memberships already given keep working until they end,
-- and someone Cher invited before the switch went off still gets their access when they sign up.

-- Server switches --------------------------------------------------------------

create table public.app_switches (
  name text primary key,
  enabled boolean not null
);
insert into public.app_switches (name, enabled) values ('manual_memberships', true);
alter table public.app_switches enable row level security;
revoke all on public.app_switches from anon, authenticated;

create function public.manual_memberships_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.app_switches where name = 'manual_memberships'), false)
$$;
revoke execute on function public.manual_memberships_on() from public, anon;
grant execute on function public.manual_memberships_on() to authenticated, service_role;

-- Where each membership came from ------------------------------------------------

-- 'store' is an App Store purchase saved by the RevenueCat webhook. 'manual' is one Coach Cher gave,
-- or one added by hand in the database. Rows from before this migration count as manual.
alter table public.memberships add column source text not null default 'manual'
  check (source in ('store', 'manual'));

-- Invites for people who paid but haven't signed up yet. Only the functions below read or write it.
create table public.member_invites (
  email text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ends_on date not null,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.member_invites enable row level security;
revoke all on public.member_invites from anon, authenticated;

-- The webhook keeps a longer membership Coach Cher gave -----------------------------

-- Same as before, with one change: a manual membership that runs at least as long as the store's
-- dates is left alone, so a website payer who also buys (or refunds) in the app never loses days.
create or replace function public.apply_store_membership(member uuid, starts date, ends date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  cur public.memberships%rowtype;
  first_day date;
begin
  if not exists (select 1 from public.profiles where id = member) then
    return 'no_profile';
  end if;

  select * into cur from public.memberships m where m.user_id = member;
  if found and cur.source = 'manual' and cur.ends_on >= ends then
    return 'kept_manual';
  end if;

  -- Keep the earliest start, so a renewal doesn't move it forward.
  first_day := least(coalesce(cur.starts_on, starts), starts);

  -- Refunded or expired on the day it started: no access left.
  if ends <= first_day then
    delete from public.memberships where user_id = member;
    return 'removed';
  end if;

  insert into public.memberships (user_id, starts_on, ends_on, source) values (member, first_day, ends, 'store')
  on conflict (user_id) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on, source = 'store';
  return 'saved';
end
$$;

-- Coach functions -------------------------------------------------------------------

-- Gives or extends a membership until `ends` (the first day without access).
-- Returns 'saved', 'invited' (no account with that email yet), 'coach', 'store' (an active App Store
-- membership, left alone) or 'removed' (removed from the community, left alone).
create function public.coach_give_membership(member_email text, ends date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  clean text := lower(trim(member_email));
  member uuid;
  cur public.memberships%rowtype;
begin
  if auth.uid() is null or not public.is_coach() then
    raise exception 'Only a coach can give access';
  end if;
  if not public.manual_memberships_on() then
    raise exception 'Member access is switched off';
  end if;
  if clean is null or clean !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address';
  end if;
  if ends is null or ends <= current_date or ends > current_date + 731 then
    raise exception 'Choose an end date within the next two years';
  end if;

  select id into member from auth.users where lower(email) = clean limit 1;
  if member is null or not exists (select 1 from public.profiles where id = member) then
    insert into public.member_invites (email, ends_on, invited_by) values (clean, ends, auth.uid())
    on conflict (email) do update set ends_on = excluded.ends_on, invited_by = excluded.invited_by, created_at = now();
    return 'invited';
  end if;

  if exists (select 1 from public.profiles where id = member and role = 'coach') then
    return 'coach';
  end if;
  if exists (select 1 from public.removed_members where user_id = member) then
    return 'removed';
  end if;

  select * into cur from public.memberships where user_id = member;
  if found and cur.source = 'store' and cur.ends_on > current_date then
    return 'store';
  end if;

  insert into public.memberships (user_id, starts_on, ends_on, source)
  values (member, current_date, ends, 'manual')
  on conflict (user_id) do update
    set starts_on = least(public.memberships.starts_on, current_date), ends_on = excluded.ends_on, source = 'manual';
  delete from public.member_invites where email = clean;
  return 'saved';
end
$$;

-- Ends a manual membership today, or cancels an invite. Returns 'ended', 'cancelled', 'store' or 'not_found'.
create function public.coach_end_membership(member_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  clean text := lower(trim(member_email));
  member uuid;
  cur public.memberships%rowtype;
begin
  if auth.uid() is null or not public.is_coach() then
    raise exception 'Only a coach can end access';
  end if;
  if not public.manual_memberships_on() then
    raise exception 'Member access is switched off';
  end if;

  delete from public.member_invites where email = clean;
  if found then
    return 'cancelled';
  end if;

  select id into member from auth.users where lower(email) = clean limit 1;
  select * into cur from public.memberships where user_id = member;
  if not found then
    return 'not_found';
  end if;
  if cur.source = 'store' then
    return 'store';
  end if;

  -- Ending today shows them "Your membership has ended". One that started today is removed instead.
  if cur.starts_on < current_date then
    update public.memberships set ends_on = least(ends_on, current_date) where user_id = member;
  else
    delete from public.memberships where user_id = member;
  end if;
  return 'ended';
end
$$;

-- Everyone with a membership or an invite, for the Member access screen. Coach only.
create function public.coach_member_access()
returns table (email text, display_name text, user_id uuid, starts_on date, ends_on date, source text, pending boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_coach() then
    raise exception 'Only a coach can see member access';
  end if;
  return query
    select i.email, null::text, null::uuid, null::date, i.ends_on, 'manual'::text, true
    from public.member_invites i
    union all
    select lower(u.email)::text, p.display_name, m.user_id, m.starts_on, m.ends_on, m.source, false
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
    where p.role <> 'coach'
    order by 7 desc, 5 desc;
end
$$;

revoke execute on function public.coach_give_membership(text, date), public.coach_end_membership(text),
  public.coach_member_access() from public, anon;
grant execute on function public.coach_give_membership(text, date), public.coach_end_membership(text),
  public.coach_member_access() to authenticated;

-- On sign-up, an invite becomes a membership ------------------------------------------

-- Runs after on_auth_user_created (triggers run in name order), so the profile exists. It never
-- blocks a sign-up: if anything goes wrong the invite stays and Cher can give access again.
create function public.apply_member_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  clean text := lower(trim(to_jsonb(new) ->> 'email'));
  invite public.member_invites%rowtype;
begin
  if clean is null then
    return new;
  end if;
  select * into invite from public.member_invites where email = clean;
  if not found then
    return new;
  end if;
  if invite.ends_on > current_date and exists (select 1 from public.profiles where id = new.id) then
    insert into public.memberships (user_id, starts_on, ends_on, source)
    values (new.id, current_date, invite.ends_on, 'manual')
    on conflict (user_id) do nothing;
  end if;
  delete from public.member_invites where email = clean;
  return new;
exception when others then
  raise warning 'apply_member_invite: %', sqlerrm;
  return new;
end
$$;
revoke execute on function public.apply_member_invite() from public, anon, authenticated;

create trigger on_auth_user_invited
  after insert on auth.users
  for each row execute function public.apply_member_invite();
