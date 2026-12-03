-- HABITSTACKERS initial schema. Row Level Security is on for every table.

-- Tables -------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 60),
  date_of_birth date not null,
  role text not null default 'member' check (role in ('member', 'coach')),
  why text check (char_length(why) <= 200),
  support_style text check (support_style in ('gentle_nudges', 'coach_check_ins', 'community_cheer')),
  created_at timestamptz not null default now()
);

-- Append-only record of every consent given or withdrawn.
create table public.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('terms', 'marketing', 'coach_journal', 'birthday')),
  granted boolean not null,
  created_at timestamptz not null default now()
);

-- Written only by the server after a verified purchase.
create table public.memberships (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on)
);

create table public.stacks (
  id uuid primary key default gen_random_uuid(),
  month date not null unique check (extract(day from month) = 1)
);

-- Position 1 to 3, unique per side, so each side holds at most 3 tasks.
create table public.stack_tasks (
  id uuid primary key default gen_random_uuid(),
  stack_id uuid not null references public.stacks (id) on delete cascade,
  side text not null check (side in ('inner', 'outer')),
  position int not null check (position between 1 and 3),
  when_label text not null,
  title text not null,
  detail text not null default '',
  unique (stack_id, side, position)
);

create table public.check_ins (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task_id uuid not null references public.stack_tasks (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id, day)
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  body text not null check (char_length(body) <= 5000),
  shared_with_community boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

-- One thread per member, between that member and the coach.
create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Helpers ------------------------------------------------------------------

create function public.is_coach() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coach')
$$;

create function public.has_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_coach() or exists (
    select 1 from public.memberships
    where user_id = auth.uid() and current_date >= starts_on and current_date < ends_on
  )
$$;

create function public.allows_coach_journal(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select granted from public.consent_events
    where user_id = member and kind = 'coach_journal'
      and (member = auth.uid() or public.is_coach())
    order by id desc limit 1
  ), false)
$$;

-- Sign-up: creates the profile and refuses anyone under 18 or without terms consent.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dob date := (new.raw_user_meta_data ->> 'date_of_birth')::date;
begin
  if dob is null or dob > (current_date - interval '18 years')::date then
    raise exception 'Members must be 18 or older';
  end if;
  if coalesce((new.raw_user_meta_data ->> 'accepted_terms')::boolean, false) is not true then
    raise exception 'Terms and Privacy Policy must be accepted';
  end if;
  insert into public.profiles (id, display_name, date_of_birth)
  values (new.id, new.raw_user_meta_data ->> 'display_name', dob);
  insert into public.consent_events (user_id, kind, granted) values
    (new.id, 'terms', true),
    (new.id, 'marketing', coalesce((new.raw_user_meta_data ->> 'marketing')::boolean, false));
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- In-app account deletion (Apple guideline 5.1.1(v)). Everything cascades.
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke execute on function public.allows_coach_journal(uuid) from public, anon;
grant execute on function public.allows_coach_journal(uuid) to authenticated;

-- Privileges: start from nothing, grant only what the app needs -------------

revoke all on public.profiles, public.consent_events, public.memberships, public.stacks,
  public.stack_tasks, public.check_ins, public.journal_entries, public.announcements,
  public.direct_messages from anon, authenticated;

grant select on public.profiles, public.consent_events, public.memberships to authenticated;
-- Members can never change their own role or date of birth.
grant update (display_name, why, support_style) on public.profiles to authenticated;
grant insert (user_id, kind, granted) on public.consent_events to authenticated;
grant select, insert, update, delete on public.stacks, public.stack_tasks,
  public.journal_entries, public.announcements to authenticated;
grant select, insert, delete on public.check_ins, public.direct_messages to authenticated;

-- Row Level Security -------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.consent_events enable row level security;
alter table public.memberships enable row level security;
alter table public.stacks enable row level security;
alter table public.stack_tasks enable row level security;
alter table public.check_ins enable row level security;
alter table public.journal_entries enable row level security;
alter table public.announcements enable row level security;
alter table public.direct_messages enable row level security;

create policy "read own or coach" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_coach());
create policy "update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "read own or coach" on public.consent_events for select to authenticated
  using (user_id = auth.uid() or public.is_coach());
create policy "record own" on public.consent_events for insert to authenticated
  with check (user_id = auth.uid());

create policy "read own or coach" on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_coach());

create policy "members read" on public.stacks for select to authenticated using (public.has_access());
create policy "coach writes" on public.stacks for all to authenticated
  using (public.is_coach()) with check (public.is_coach());
create policy "members read" on public.stack_tasks for select to authenticated using (public.has_access());
create policy "coach writes" on public.stack_tasks for all to authenticated
  using (public.is_coach()) with check (public.is_coach());

create policy "read own or coach" on public.check_ins for select to authenticated
  using (user_id = auth.uid() or public.is_coach());
create policy "add own" on public.check_ins for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy "remove own" on public.check_ins for delete to authenticated
  using (user_id = auth.uid());

-- Private by default. The coach needs the member's opt-in unless the entry is shared.
create policy "read allowed" on public.journal_entries for select to authenticated
  using (
    user_id = auth.uid()
    or (shared_with_community and public.has_access())
    or (public.is_coach() and public.allows_coach_journal(user_id))
  );
create policy "add own" on public.journal_entries for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy "update own" on public.journal_entries for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own" on public.journal_entries for delete to authenticated
  using (user_id = auth.uid());

create policy "members read" on public.announcements for select to authenticated using (public.has_access());
create policy "coach writes" on public.announcements for all to authenticated
  using (public.is_coach()) with check (public.is_coach());

create policy "read own thread or coach" on public.direct_messages for select to authenticated
  using (member_id = auth.uid() or public.is_coach());
create policy "send in own thread or as coach" on public.direct_messages for insert to authenticated
  with check (sender_id = auth.uid() and (public.is_coach() or (member_id = auth.uid() and public.has_access())));
create policy "delete own message" on public.direct_messages for delete to authenticated
  using (sender_id = auth.uid());
