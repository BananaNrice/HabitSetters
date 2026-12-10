-- Reflections with photos, sharing, the community feed and moderation.
-- Builds on journal_entries (one reflection per task per day, text and/or photos).
-- Row Level Security stays on for every new table.

-- Months have a topic -------------------------------------------------------

alter table public.stacks add column topic text check (char_length(topic) <= 60);

-- Helpers -------------------------------------------------------------------

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- True when either member has blocked the other.
create function public.is_blocked_between(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid())
  )
$$;
revoke execute on function public.is_blocked_between(uuid) from public, anon;
grant execute on function public.is_blocked_between(uuid) to authenticated;

-- Sharing -------------------------------------------------------------------

alter table public.journal_entries add column shared_at timestamptz;

create function public.set_shared_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.shared_with_community then
    if tg_op = 'INSERT' or not old.shared_with_community then new.shared_at := now(); end if;
  else
    new.shared_at := null;
  end if;
  return new;
end
$$;

create trigger journal_entries_shared_at
  before insert or update on public.journal_entries
  for each row execute function public.set_shared_at();

-- A shared entry is visible to members with access, unless either side blocked the other.
drop policy "read allowed" on public.journal_entries;
create policy "read allowed" on public.journal_entries for select to authenticated
  using (
    user_id = auth.uid()
    or (shared_with_community and public.has_access() and not public.is_blocked_between(user_id))
    or (public.is_coach() and public.allows_coach_journal(user_id))
  );

-- Photos --------------------------------------------------------------------

create table public.reflection_photos (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Storage path: <user id>/<entry id>/<position>.jpg
  path text not null unique,
  position int not null check (position between 1 and 4),
  created_at timestamptz not null default now(),
  unique (entry_id, position)
);

revoke all on public.reflection_photos from anon, authenticated;
grant select, insert, delete on public.reflection_photos to authenticated;
alter table public.reflection_photos enable row level security;

-- Whoever can read the entry can read its photo rows.
create policy "read with the entry" on public.reflection_photos for select to authenticated
  using (exists (select 1 from public.journal_entries e where e.id = entry_id));
create policy "add own" on public.reflection_photos for insert to authenticated
  with check (
    user_id = auth.uid()
    and path like auth.uid()::text || '/%'
    and exists (select 1 from public.journal_entries e where e.id = entry_id and e.user_id = auth.uid())
  );
create policy "delete own" on public.reflection_photos for delete to authenticated
  using (user_id = auth.uid());

-- Private bucket. JPEG only, 5 MB each; the app shrinks photos and removes location data first.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reflection-photos', 'reflection-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'reflection-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_access()
  );
-- Own files, or a file whose photo row the member can see (shared, or coach with opt-in).
create policy "read allowed photos" on storage.objects for select to authenticated
  using (
    bucket_id = 'reflection-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.reflection_photos p where p.path = name)
    )
  );
create policy "delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'reflection-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Cheers (a simple like, no comments) ----------------------------------------

create table public.cheers (
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);

revoke all on public.cheers from anon, authenticated;
grant select, insert, delete on public.cheers to authenticated;
alter table public.cheers enable row level security;

create policy "read own" on public.cheers for select to authenticated using (user_id = auth.uid());
create policy "cheer a visible shared entry" on public.cheers for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.has_access()
    and exists (select 1 from public.journal_entries e where e.id = entry_id and e.shared_with_community)
  );
create policy "remove own" on public.cheers for delete to authenticated using (user_id = auth.uid());

-- Reports and blocks ----------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  entry_id uuid references public.journal_entries (id) on delete set null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('harassment', 'inappropriate', 'spam', 'privacy', 'other')),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  unique (reporter_id, entry_id)
);

revoke all on public.reports from anon, authenticated;
grant select, insert on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
alter table public.reports enable row level security;

create policy "read own or coach" on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_coach());
create policy "report a visible shared entry" on public.reports for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and public.has_access()
    and exists (
      select 1 from public.journal_entries e
      where e.id = entry_id and e.shared_with_community and e.user_id = author_id
    )
  );
create policy "coach resolves" on public.reports for update to authenticated
  using (public.is_coach()) with check (public.is_coach());

revoke all on public.blocks from anon, authenticated;
grant select, insert, delete on public.blocks to authenticated;
alter table public.blocks enable row level security;

create policy "own blocks" on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- Coach removes a post: it goes back to private, the member keeps their copy, reports are closed.
create function public.coach_unshare(entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_coach() then raise exception 'Only the coach can remove posts'; end if;
  update public.journal_entries set shared_with_community = false where id = entry;
  update public.reports set status = 'resolved' where entry_id = entry and status = 'open';
end
$$;
revoke execute on function public.coach_unshare(uuid) from public, anon;
grant execute on function public.coach_unshare(uuid) to authenticated;

-- The community feed ----------------------------------------------------------
-- Gives members the author's display name and nothing else from their profile.

create function public.community_feed(page_size int default 20, before_time timestamptz default null)
returns table (
  entry_id uuid, author_id uuid, author_name text, is_mine boolean, day date, body text,
  topic text, task_title text, shared_at timestamptz, photo_paths text[], cheers bigint, cheered boolean
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id, p.display_name, e.user_id = auth.uid(), e.day, e.body,
    s.topic, t.title, e.shared_at,
    coalesce((select array_agg(ph.path order by ph.position) from public.reflection_photos ph where ph.entry_id = e.id), '{}'),
    (select count(*) from public.cheers c where c.entry_id = e.id),
    exists (select 1 from public.cheers c where c.entry_id = e.id and c.user_id = auth.uid())
  from public.journal_entries e
  join public.profiles p on p.id = e.user_id
  left join public.stack_tasks t on t.id = e.task_id
  left join public.stacks s on s.id = t.stack_id
  where e.shared_with_community
    and public.has_access()
    and not public.is_blocked_between(e.user_id)
    and (before_time is null or e.shared_at < before_time)
  order by e.shared_at desc
  limit least(greatest(page_size, 1), 50)
$$;
revoke execute on function public.community_feed(int, timestamptz) from public, anon;
grant execute on function public.community_feed(int, timestamptz) to authenticated;
