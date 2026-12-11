-- Community feed: members and coaches share thoughts, photos and links, reply to a message,
-- react with emojis, and report posts. Announcements stay separate.

create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  reply_to uuid references public.feed_posts (id) on delete set null,
  photos text[] not null default '{}' check (cardinality(photos) <= 4),
  link_url text check (link_url is null or (link_url ~* '^https://' and char_length(link_url) <= 500)),
  link_title text check (link_title is null or char_length(link_title) <= 200),
  link_image text check (link_image is null or (link_image ~* '^https://' and char_length(link_image) <= 500)),
  link_site text check (link_site is null or char_length(link_site) <= 100),
  created_at timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or cardinality(photos) > 0 or link_url is not null)
);
create index feed_posts_created on public.feed_posts (created_at desc);

create table public.feed_reactions (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  primary key (post_id, user_id, emoji)
);

create table public.feed_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id)
);

revoke all on public.feed_posts, public.feed_reactions, public.feed_reports from anon, authenticated;
grant select, insert, delete on public.feed_posts to authenticated;
grant select, insert, delete on public.feed_reactions to authenticated;
grant select, insert, delete on public.feed_reports to authenticated;

alter table public.feed_posts enable row level security;
alter table public.feed_reactions enable row level security;
alter table public.feed_reports enable row level security;

create policy "read feed" on public.feed_posts for select to authenticated using (public.has_access());
create policy "post to feed" on public.feed_posts for insert to authenticated
  with check (author_id = auth.uid() and public.has_access());
create policy "delete own or coach" on public.feed_posts for delete to authenticated
  using (author_id = auth.uid() or public.is_coach());

create policy "read reactions" on public.feed_reactions for select to authenticated using (public.has_access());
create policy "react" on public.feed_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy "remove own reaction" on public.feed_reactions for delete to authenticated
  using (user_id = auth.uid());

-- A member can see that they reported something; a coach sees every report and can dismiss it.
create policy "read reports" on public.feed_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_coach());
create policy "report a post" on public.feed_reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.has_access());
create policy "coach dismisses reports" on public.feed_reports for delete to authenticated
  using (public.is_coach());

-- The feed with author names. Members cannot read each other's profiles directly,
-- so this function adds the display name (and whether the author is a coach).
create or replace function public.load_feed(lim int default 100)
returns table (
  id uuid, author_id uuid, author_name text, author_is_coach boolean, body text,
  reply_to uuid, reply_body text, reply_author text, photos text[],
  link_url text, link_title text, link_image text, link_site text, created_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select p.id, p.author_id, a.display_name, (a.role = 'coach'), p.body,
           p.reply_to, left(r.body, 200), ra.display_name, p.photos,
           p.link_url, p.link_title, p.link_image, p.link_site, p.created_at
    from public.feed_posts p
    join public.profiles a on a.id = p.author_id
    left join public.feed_posts r on r.id = p.reply_to
    left join public.profiles ra on ra.id = r.author_id
    order by p.created_at desc
    limit least(greatest(lim, 1), 200);
end;
$$;
revoke all on function public.load_feed(int) from public, anon;
grant execute on function public.load_feed(int) to authenticated;

-- Photos: private bucket, JPEG only, 5 MB each, in the author's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feed', 'feed', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "members upload feed photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'feed' and (storage.foldername(name))[1] = auth.uid()::text and public.has_access());
create policy "members read feed photos" on storage.objects for select to authenticated
  using (bucket_id = 'feed' and public.has_access());
create policy "delete own or coach feed photos" on storage.objects for delete to authenticated
  using (bucket_id = 'feed' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_coach()));
