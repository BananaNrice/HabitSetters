-- Block a member: their feed posts disappear for the person who blocked them.
-- Members can't read each other's profiles, so all access goes through these functions.
-- A coach can't be blocked (members must always be able to reach their coach).

create table public.blocked_members (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

revoke all on public.blocked_members from anon, authenticated;
alter table public.blocked_members enable row level security;
-- No direct access: reads and writes go through the functions below.

create function public.block_member(target uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You cannot block yourself';
  end if;
  if exists (select 1 from public.profiles where id = target and role = 'coach') then
    raise exception 'You cannot block your coach';
  end if;
  insert into public.blocked_members (blocker_id, blocked_id) values (auth.uid(), target)
  on conflict do nothing;
end;
$$;

create function public.unblock_member(target uuid)
returns void
language sql security definer set search_path = public
as $$
  delete from public.blocked_members where blocker_id = auth.uid() and blocked_id = target;
$$;

create function public.load_blocked()
returns table (id uuid, display_name text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.display_name
  from public.blocked_members b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

revoke all on function public.block_member(uuid), public.unblock_member(uuid), public.load_blocked() from public, anon;
grant execute on function public.block_member(uuid), public.unblock_member(uuid), public.load_blocked() to authenticated;

-- The feed, without posts from people you blocked (and without their text quoted in replies).
drop function if exists public.load_feed(int);
create function public.load_feed(lim int default 100)
returns table (
  id uuid, author_id uuid, author_name text, author_is_coach boolean, body text,
  reply_to uuid, reply_body text, reply_author text, photos text[],
  link_url text, link_title text, link_image text, link_site text, source_title text, created_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select p.id, p.author_id, a.display_name, (a.role = 'coach'), p.body,
           p.reply_to,
           case when rb.blocked_id is null then left(r.body, 200) else null end,
           ra.display_name, p.photos,
           p.link_url, p.link_title, p.link_image, p.link_site, p.source_title, p.created_at
    from public.feed_posts p
    join public.profiles a on a.id = p.author_id
    left join public.feed_posts r on r.id = p.reply_to
    left join public.profiles ra on ra.id = r.author_id
    left join public.blocked_members rb on rb.blocker_id = auth.uid() and rb.blocked_id = r.author_id
    where not exists (
      select 1 from public.blocked_members b where b.blocker_id = auth.uid() and b.blocked_id = p.author_id
    )
    order by p.created_at desc
    limit least(greatest(lim, 1), 200);
end;
$$;
revoke all on function public.load_feed(int) from public, anon;
grant execute on function public.load_feed(int) to authenticated;
