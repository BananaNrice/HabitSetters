-- Photos and files in one-to-one chats: chats between two members (member_messages) and each
-- member's chat with the coach (direct_messages). Run after 20261224000000_coach_nudges.sql.
--
-- Files live in the private "chat" bucket, in the sender's own folder: <sender id>/<random>.<ext>.
-- Photos are saved again as JPEG on the phone first, which drops location and camera details.
-- Who can open a file follows who can read the message it came with:
--   * a chat between two members: only those two people. The coach can open a file only when a
--     member reported the message it came with, as the Privacy Policy says;
--   * a member's chat with the coach: that member and the coach.
-- Storage files are not deleted with database rows, so the app removes them: when a message is
-- deleted, when a reported message is taken down, when the coach removes a member, and before an
-- account is deleted. The policies below allow exactly those cases.

-- 1. The attachment columns. A message has text, an attachment, or both.
alter table public.member_messages
  add column attachment_path text,
  add column attachment_kind text,
  add column attachment_name text,
  add column attachment_type text,
  add column attachment_size integer;
alter table public.direct_messages
  add column attachment_path text,
  add column attachment_kind text,
  add column attachment_name text,
  add column attachment_type text,
  add column attachment_size integer;

alter table public.member_messages drop constraint member_messages_body_check;
alter table public.member_messages add constraint member_messages_body_check
  check (char_length(body) <= 2000 and (char_length(btrim(body)) >= 1 or attachment_path is not null));
alter table public.direct_messages drop constraint direct_messages_body_check;
alter table public.direct_messages add constraint direct_messages_body_check
  check (char_length(body) <= 2000 and (char_length(body) >= 1 or attachment_path is not null));

-- The types a chat accepts. Photos are always JPEG; files are PDFs and common office documents.
create function public.chat_attachment_ok(sender uuid, path text, kind text, name text, mime text, size integer)
returns boolean
language sql immutable set search_path = '' as $$
  select case
    when path is null then kind is null and name is null and mime is null and size is null
    else path ~ ('^' || sender::text || '/[A-Za-z0-9_-]{6,64}\.(jpg|pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv|rtf)$')
      and coalesce(char_length(name) between 1 and 200, false)
      and coalesce(size between 1 and 10485760, false)
      and (
        (kind = 'photo' and mime = 'image/jpeg' and path like '%.jpg')
        or (kind = 'file' and mime in (
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'text/plain',
          'text/csv',
          'application/rtf'))
      )
  end
$$;

alter table public.member_messages add constraint member_messages_attachment_check
  check (public.chat_attachment_ok(sender_id, attachment_path, attachment_kind, attachment_name, attachment_type, attachment_size));
alter table public.direct_messages add constraint direct_messages_attachment_check
  check (public.chat_attachment_ok(sender_id, attachment_path, attachment_kind, attachment_name, attachment_type, attachment_size));

-- One file belongs to one message, so a file can never be shared into a second chat.
create unique index member_messages_attachment on public.member_messages (attachment_path) where attachment_path is not null;
create unique index direct_messages_attachment on public.direct_messages (attachment_path) where attachment_path is not null;

-- 2. The private bucket. 10 MB per file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 10485760, array[
  'image/jpeg',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/rtf'
])
on conflict (id) do nothing;

-- True when the signed-in person may open this chat file (see the top of this file).
create function public.can_open_chat_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.member_messages m
      where m.attachment_path = path and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())
    )
    or exists (
      select 1 from public.direct_messages d
      where d.attachment_path = path and (d.member_id = auth.uid() or public.is_coach())
    )
    or (
      public.is_coach() and exists (
        select 1 from public.chat_reports r, jsonb_array_elements(r.messages) e
        where e ->> 'attachment_path' = path
      )
    )
  )
$$;
revoke execute on function public.can_open_chat_file(text) from public, anon;
grant execute on function public.can_open_chat_file(text) to authenticated;

-- True when this is a coach and the file was left behind by a member the coach removed: it is no
-- longer part of any message, because removing a member deletes the messages they sent to members.
create function public.removed_member_chat_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_coach()
    and exists (select 1 from public.removed_members rm where rm.user_id::text = split_part(path, '/', 1))
    and not exists (select 1 from public.member_messages m where m.attachment_path = path)
    and not exists (select 1 from public.direct_messages d where d.attachment_path = path)
$$;
revoke execute on function public.removed_member_chat_file(text) from public, anon;
grant execute on function public.removed_member_chat_file(text) to authenticated;

create policy "send chat files" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[1] = auth.uid()::text and public.has_access());
create policy "open chat files" on storage.objects for select to authenticated
  using (
    bucket_id = 'chat' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_open_chat_file(name)
      or public.removed_member_chat_file(name)
    )
  );
create policy "remove chat files" on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_open_chat_file(name)
      or public.removed_member_chat_file(name)
    )
  );

-- 3. Sending to another member with an optional attachment. The old two-argument call still works.
drop function public.send_member_message(uuid, text);
create function public.send_member_message(
  recipient uuid,
  message text default '',
  file_path text default null,
  file_kind text default null,
  file_name text default null,
  file_type text default null,
  file_size integer default null
)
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
  insert into public.member_messages (sender_id, recipient_id, body, attachment_path, attachment_kind, attachment_name, attachment_type, attachment_size)
  values (auth.uid(), recipient, btrim(coalesce(message, '')), file_path, file_kind, file_name, file_type, file_size)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.send_member_message(uuid, text, text, text, text, text, integer) from public, anon;
grant execute on function public.send_member_message(uuid, text, text, text, text, text, integer) to authenticated;

-- 4. Chat lists: a message with only an attachment shows "Sent a photo" or "Sent a file".
create function public.chat_preview(body text, kind text) returns text
language sql immutable set search_path = '' as $$
  select case
    when btrim(body) <> '' then body
    when kind = 'photo' then 'Sent a photo'
    when kind = 'file' then 'Sent a file'
    else body
  end
$$;

create or replace function public.member_conversations()
returns table (other_id uuid, other_name text, last_body text, last_at timestamptz, last_from_me boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_access() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select c.other, p.display_name, public.chat_preview(c.body, c.kind), c.created_at, c.mine
    from (
      select distinct on (x.other) x.other, x.body, x.kind, x.created_at, x.mine
      from (
        select case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as other,
               m.body, m.attachment_kind as kind, m.created_at, m.sender_id = auth.uid() as mine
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

create or replace function public.coach_inbox()
returns table (member_id uuid, member_name text, last_body text, last_at timestamptz, last_from_member boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_coach() then
    raise exception 'No access' using errcode = '42501';
  end if;
  return query
    select d.member_id, p.display_name, public.chat_preview(d.body, d.attachment_kind), d.created_at, d.sender_id = d.member_id
    from (
      select distinct on (m.member_id) m.member_id, m.sender_id, m.body, m.attachment_kind, m.created_at
      from public.direct_messages m
      order by m.member_id, m.created_at desc
    ) d
    join public.profiles p on p.id = d.member_id and p.role = 'member'
    order by d.created_at desc;
end;
$$;

-- 5. A report carries the reported messages' attachments too, so the coach can open them.
create or replace function public.report_member_chat(target uuid, message uuid default null, reason text default '')
returns void
language plpgsql security definer set search_path = public
as $$
declare
  copies jsonb;
begin
  if auth.uid() is null or not public.has_access() or public.is_coach() then
    raise exception 'No access' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You cannot report yourself';
  end if;
  if not exists (select 1 from public.profiles where id = target and role = 'member') then
    raise exception 'Only a member can be reported here';
  end if;
  if not exists (
    select 1 from public.member_messages
    where (sender_id = auth.uid() and recipient_id = target) or (sender_id = target and recipient_id = auth.uid())
  ) then
    raise exception 'You have no chat with this member';
  end if;

  if message is not null then
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'body', m.body, 'at', m.created_at,
      'attachment_path', m.attachment_path, 'attachment_kind', m.attachment_kind,
      'attachment_name', m.attachment_name, 'attachment_type', m.attachment_type, 'attachment_size', m.attachment_size))
    into copies
    from public.member_messages m
    where m.id = message and m.sender_id = target and m.recipient_id = auth.uid();
    if copies is null then
      raise exception 'That message can''t be reported';
    end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'body', x.body, 'at', x.created_at,
      'attachment_path', x.attachment_path, 'attachment_kind', x.attachment_kind,
      'attachment_name', x.attachment_name, 'attachment_type', x.attachment_type, 'attachment_size', x.attachment_size)
      order by x.created_at desc), '[]'::jsonb)
    into copies
    from (
      select m.id, m.body, m.created_at, m.attachment_path, m.attachment_kind, m.attachment_name, m.attachment_type, m.attachment_size
      from public.member_messages m
      where m.sender_id = target and m.recipient_id = auth.uid()
      order by m.created_at desc
      limit 5
    ) x;
  end if;

  insert into public.chat_reports (reporter_id, reported_id, messages, reason)
  values (auth.uid(), target, copies, left(coalesce(reason, ''), 300));
end;
$$;

-- 6. So a removed member sees why they can't get in, and is told to cancel their Apple subscription.
create function public.am_i_removed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.removed_members where user_id = auth.uid())
$$;
revoke execute on function public.am_i_removed() from public, anon;
grant execute on function public.am_i_removed() to authenticated;
