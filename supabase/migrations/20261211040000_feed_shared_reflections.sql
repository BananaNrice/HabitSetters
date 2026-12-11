-- A reflection a member chooses to share is posted to the feed. The post remembers which
-- reflection it came from, so unsharing or deleting the reflection removes the post.

alter table public.feed_posts
  add column source_task text check (source_task is null or char_length(source_task) <= 100),
  add column source_day text check (source_day is null or source_day ~ '^\d{4}-\d{2}-\d{2}$'),
  add column source_title text check (source_title is null or char_length(source_title) <= 120);

create unique index feed_posts_source on public.feed_posts (author_id, source_task, source_day)
  where source_task is not null;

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
           p.reply_to, left(r.body, 200), ra.display_name, p.photos,
           p.link_url, p.link_title, p.link_image, p.link_site, p.source_title, p.created_at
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
