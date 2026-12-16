-- Private messages between members, opened from the plus button on Community > Individual.
-- The coach thread stays in direct_messages; this table only holds member-to-member chats.
-- Members can't read each other's profiles, so the people list and conversation list go
-- through the functions below, which leave out anyone either member has blocked.

create table public.member_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index member_messages_sender on public.member_messages (sender_id, created_at desc);
create index member_messages_recipient on public.member_messages (recipient_id, created_at desc);

revoke all on public.member_messages from anon, authenticated;
grant select, delete on public.member_messages to authenticated;
alter table public.member_messages enable row level security;

-- The two people in a conversation can read it. Coaches can too, as the Privacy Policy says,
-- so they can moderate; the app doesn't show these chats to the coach.
create policy "read own conversations or coach" on public.member_messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid() or public.is_coach());
create policy "delete own message" on public.member_messages for delete to authenticated
  using (sender_id = auth.uid());
-- No insert policy: sending goes through send_member_message().

-- True when either person has blocked the other.
create function public.blocked_either_way(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocked_members
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;
revoke execute on function public.blocked_either_way(uuid, uuid) from public, anon, authenticated;

-- Everyone a member can start a chat with: other members with an active membership, then the coach.
create function public.community_members()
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
      and not public.blocked_either_way(auth.uid(), p.id)
      and (
        p.role = 'coach'
        or exists (select 1 from public.memberships m
                   where m.user_id = p.id and current_date >= m.starts_on and current_date < m.ends_on)
      )
    order by (p.role = 'coach'), lower(p.display_name);
end;
$$;
revoke all on function public.community_members() from public, anon;
grant execute on function public.community_members() to authenticated;

-- The member's chats with other members, newest first, with the last message.
create function public.member_conversations()
returns table (other_id uuid, other_name text, last_body text, last_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select c.other, p.display_name, c.body, c.created_at
    from (
      select distinct on (x.other) x.other, x.body, x.created_at
      from (
        select case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as other, m.body, m.created_at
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

-- Sends a private message to another member. Members with an active membership only,
-- never to someone either of them has blocked.
create function public.send_member_message(recipient uuid, message text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null or not public.has_access() or public.is_coach() then
    raise exception 'No access' using errcode = '42501';
  end if;
  if recipient = auth.uid() then
    raise exception 'You cannot message yourself';
  end if;
  if not exists (
    select 1 from public.profiles p
    join public.memberships m on m.user_id = p.id
    where p.id = recipient and p.role = 'member' and current_date >= m.starts_on and current_date < m.ends_on
  ) then
    raise exception 'That member can''t get messages right now';
  end if;
  if public.blocked_either_way(auth.uid(), recipient) then
    raise exception 'You can''t message this member';
  end if;
  insert into public.member_messages (sender_id, recipient_id, body)
  values (auth.uid(), recipient, btrim(message))
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.send_member_message(uuid, text) from public, anon;
grant execute on function public.send_member_message(uuid, text) to authenticated;

-- A push to the person who got the message. The words are never in the push.
create function public.push_member_message() returns trigger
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
      'data', jsonb_build_object('kind', 'message', 'to', 'member'))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      left join public.notification_prefs n on n.user_id = pt.user_id
      where pt.user_id = new.recipient_id and coalesce(n.messages, true)
      limit 100
    ) t
  ));
  return new;
end $$;
revoke execute on function public.push_member_message() from public, anon, authenticated;
create trigger member_message_push after insert on public.member_messages
  for each row execute function public.push_member_message();
