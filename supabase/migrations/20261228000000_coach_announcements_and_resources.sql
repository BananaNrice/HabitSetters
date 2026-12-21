-- Coach Cher's requests (Dec 21):
-- 1. Announcements can be scheduled. Members only see one once its time has come, and the push
--    goes out then (a check every minute sends the ones that are due).
-- 2. Members' "new" flags on resources: a row for each resource a member has opened.
-- Deleting announcements needs no change here: the coach could already delete them.

-- 1. Scheduled announcements --------------------------------------------------------------------

alter table public.announcements
  add column publish_at timestamptz not null default now(),
  add column pushed_at timestamptz;

-- Everything posted before this change has already gone out.
update public.announcements set publish_at = created_at, pushed_at = created_at;

alter table public.announcements
  add constraint announcements_publish_window check (publish_at <= created_at + interval '1 year');

create index announcements_publish_at on public.announcements (publish_at desc);
create index announcements_due on public.announcements (publish_at) where pushed_at is null;

-- Members only see announcements whose time has come. The coach sees every one through
-- "coach writes", including the scheduled ones.
drop policy "members read" on public.announcements;
create policy "members read" on public.announcements for select to authenticated
  using (public.has_access() and publish_at <= now());

-- The push for one announcement. Bold (**) and highlight (==) marks are taken out, so the lock
-- screen shows plain words.
create function public.send_announcement_push(message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', 'New announcement',
      'body', left(regexp_replace(message, '\*\*|==', '', 'g'), 140),
      'sound', 'default', 'data', jsonb_build_object('kind', 'announcement'))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      join public.profiles p on p.id = pt.user_id and p.role = 'member'
      left join public.notification_prefs n on n.user_id = pt.user_id
      where coalesce(n.announcements, true)
        and exists (select 1 from public.memberships m
                    where m.user_id = pt.user_id and current_date >= m.starts_on and current_date < m.ends_on)
      limit 100
    ) t
  ));
end $$;
revoke execute on function public.send_announcement_push(text) from public, anon, authenticated;

-- An announcement for now goes out straight away. One for later waits for the check below.
create or replace function public.push_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.publish_at <= now() then
    update public.announcements set pushed_at = now() where id = new.id and pushed_at is null;
    perform public.send_announcement_push(new.body);
  end if;
  return new;
end $$;
revoke execute on function public.push_announcement() from public, anon, authenticated;

-- Sends every scheduled announcement whose time has come, once each. Run every minute.
create function public.push_due_announcements() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  due record;
  sent integer := 0;
begin
  for due in
    update public.announcements set pushed_at = now()
    where pushed_at is null and publish_at <= now()
    returning body
  loop
    perform public.send_announcement_push(due.body);
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke execute on function public.push_due_announcements() from public, anon, authenticated;

-- The every-minute check. Skipped where pg_cron is not available (local tests).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('push-due-announcements', '* * * * *', 'select public.push_due_announcements()');
  end if;
end $$;

-- Live: a scheduled announcement appearing, or one being deleted, reaches open apps.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'announcements') then
    alter publication supabase_realtime add table public.announcements;
  end if;
end $$;

-- 2. Which resources each member has opened ---------------------------------------------------

create table public.post_reads (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index post_reads_post on public.post_reads (post_id);

revoke all on public.post_reads from anon, authenticated;
grant select, insert on public.post_reads to authenticated;

-- Each person only sees and adds their own. The coach cannot see who opened what.
alter table public.post_reads enable row level security;
create policy "own reads" on public.post_reads for select to authenticated using (user_id = auth.uid());
create policy "mark own read" on public.post_reads for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
