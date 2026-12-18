-- One conversation per pair of people, with read state and live updates.
--
-- Threads have a key both sides agree on:
--   c:<member id>             the member's chat with the coach (direct_messages)
--   m:<smaller id>:<larger id> a chat between two members (member_messages)
-- chat_reads keeps when each person last read each thread, so the inbox can show unread chats
-- and the sender can see "Seen".

create table public.chat_reads (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  thread text not null check (
    thread ~ '^c:[0-9a-f-]{36}$' or thread ~ '^m:[0-9a-f-]{36}:[0-9a-f-]{36}$'
  ),
  read_at timestamptz not null default now(),
  primary key (user_id, thread)
);

-- True when the signed-in person is one of the two people in the thread.
create function public.in_chat_thread(thread text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when thread like 'c:%' then substr(thread, 3) = auth.uid()::text or public.is_coach()
    when thread like 'm:%' then auth.uid()::text in (split_part(thread, ':', 2), split_part(thread, ':', 3))
    else false
  end
$$;
revoke execute on function public.in_chat_thread(text) from public, anon;
grant execute on function public.in_chat_thread(text) to authenticated;

revoke all on public.chat_reads from anon, authenticated;
grant select on public.chat_reads to authenticated;
alter table public.chat_reads enable row level security;
-- You can see your own read times and the other person's read time in your own threads.
create policy "read state in own threads" on public.chat_reads for select to authenticated
  using (user_id = auth.uid() or public.in_chat_thread(thread));

-- Marks a thread read up to now. Only for threads the person is in.
create function public.mark_chat_read(thread text) returns void
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not public.in_chat_thread(mark_chat_read.thread) then
    raise exception 'No access' using errcode = '42501';
  end if;
  insert into public.chat_reads (user_id, thread, read_at) values (auth.uid(), mark_chat_read.thread, now())
  on conflict (user_id, thread) do update set read_at = excluded.read_at;
end $$;
revoke all on function public.mark_chat_read(text) from public, anon;
grant execute on function public.mark_chat_read(text) to authenticated;

-- When an account goes, so does everyone's read state for that person's chats.
create function public.forget_chat_reads() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.chat_reads
  where thread = 'c:' || old.id::text or (thread like 'm:%' and old.id::text in (split_part(thread, ':', 2), split_part(thread, ':', 3)));
  return old;
end $$;
revoke all on function public.forget_chat_reads() from public, anon, authenticated;
create trigger forget_chat_reads after delete on public.profiles
  for each row execute function public.forget_chat_reads();

-- The member chats list now also says who sent the last message, so the inbox knows what is unread.
drop function public.member_conversations();
create function public.member_conversations()
returns table (other_id uuid, other_name text, last_body text, last_at timestamptz, last_from_me boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select c.other, p.display_name, c.body, c.created_at, c.mine
    from (
      select distinct on (x.other) x.other, x.body, x.created_at, x.mine
      from (
        select case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as other,
               m.body, m.created_at, m.sender_id = auth.uid() as mine
        from public.member_messages m
        where m.sender_id = auth.uid() or m.recipient_id = auth.uid()
      ) x
      order by x.other, x.created_at desc
    ) c
    join public.profiles p on p.id = c.other
    where not public.blocked_either_way(auth.uid(), c.other)
    order by c.created_at desc;
end;
$$;
revoke all on function public.member_conversations() from public, anon;
grant execute on function public.member_conversations() to authenticated;

-- The coach's chat list: each member's newest message, without loading every message.
create function public.coach_inbox()
returns table (member_id uuid, member_name text, last_body text, last_at timestamptz, last_from_member boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_coach() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select d.member_id, p.display_name, d.body, d.created_at, d.sender_id = d.member_id
    from (
      select distinct on (m.member_id) m.member_id, m.sender_id, m.body, m.created_at
      from public.direct_messages m
      order by m.member_id, m.created_at desc
    ) d
    join public.profiles p on p.id = d.member_id and p.role = 'member'
    order by d.created_at desc;
end;
$$;
revoke all on function public.coach_inbox() from public, anon;
grant execute on function public.coach_inbox() to authenticated;
create index if not exists direct_messages_member_time on public.direct_messages (member_id, created_at desc);

-- Pushes now say which chat to open when tapped.
create or replace function public.push_direct_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  from_member boolean := new.sender_id = new.member_id;
  member_name text;
begin
  select display_name into member_name from public.profiles where id = new.member_id;
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', case when from_member then coalesce(member_name, 'A member') else 'Message from your coach' end,
      'body', 'Open the app to read it.',
      'sound', 'default',
      'data', jsonb_build_object(
        'kind', 'message',
        'to', case when from_member then 'coach' else 'member' end,
        'peer', case when from_member then new.member_id::text else 'coach' end))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      join public.profiles p on p.id = pt.user_id
      left join public.notification_prefs n on n.user_id = pt.user_id
      where coalesce(n.messages, true)
        and pt.user_id <> new.sender_id
        and ((from_member and p.role = 'coach') or (not from_member and pt.user_id = new.member_id))
      limit 100
    ) t
  ));
  return new;
end $$;

create or replace function public.push_member_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sender_name text;
begin
  select display_name into sender_name from public.profiles where id = new.sender_id;
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', coalesce(sender_name, 'A member'),
      'body', 'Sent you a message. Open the app to read it.',
      'sound', 'default',
      'data', jsonb_build_object('kind', 'message', 'to', 'member', 'peer', new.sender_id::text))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      left join public.notification_prefs n on n.user_id = pt.user_id
      where pt.user_id = new.recipient_id and coalesce(n.messages, true)
      limit 100
    ) t
  ));
  return new;
end $$;

-- Live updates: Supabase Realtime sends new rows to the app, still filtered by the policies above.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.direct_messages, public.member_messages, public.chat_reads;
  end if;
end $$;
