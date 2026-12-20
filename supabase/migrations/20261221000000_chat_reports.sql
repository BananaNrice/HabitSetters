-- Reporting in private chats between members, for Apple's rules on user content (guideline 1.2).
-- Run after 20261220000000_member_chats_private.sql.
--
-- The coach can't read chats between members. So when a member reports, the report carries a
-- copy of the messages being reported: the member who reports chooses to share them with the
-- coach. Only messages the reported member sent to the reporter are copied, never the reporter's
-- own words. As with feed reports, the coach is not told who reported.

create table public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles (id) on delete set null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  -- Copies of the reported messages, newest first: [{ "id", "body", "at" }].
  messages jsonb not null default '[]'::jsonb,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now()
);
create index chat_reports_reported on public.chat_reports (reported_id);
create index chat_reports_reporter on public.chat_reports (reporter_id);

revoke all on public.chat_reports from anon, authenticated;
alter table public.chat_reports enable row level security;
-- No direct access: the functions below are the only way in or out.

-- A member reports another member from their private chat. With a message id, that one message
-- is reported; without one, the last 5 messages the other member sent them.
create function public.report_member_chat(target uuid, message uuid default null, reason text default '')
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
    select jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'at', m.created_at))
    into copies
    from public.member_messages m
    where m.id = message and m.sender_id = target and m.recipient_id = auth.uid();
    if copies is null then
      raise exception 'That message can''t be reported';
    end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    into copies
    from (
      select m.id, m.body, m.created_at from public.member_messages m
      where m.sender_id = target and m.recipient_id = auth.uid()
      order by m.created_at desc
      limit 5
    ) x;
  end if;

  insert into public.chat_reports (reporter_id, reported_id, messages, reason)
  values (auth.uid(), target, copies, left(coalesce(reason, ''), 300));
end;
$$;
revoke all on function public.report_member_chat(uuid, uuid, text) from public, anon;
grant execute on function public.report_member_chat(uuid, uuid, text) to authenticated;

-- Coach only: open chat reports, newest first. The reporter is not named.
create function public.load_chat_reports()
returns table (id uuid, reported_id uuid, reported_name text, reported_removed boolean, messages jsonb, reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_coach() then
    raise exception 'Only a coach can do this' using errcode = '42501';
  end if;
  return query
    select r.id, r.reported_id, p.display_name,
           exists (select 1 from public.removed_members rm where rm.user_id = r.reported_id),
           r.messages, r.reason, r.created_at
    from public.chat_reports r
    join public.profiles p on p.id = r.reported_id
    order by r.created_at desc;
end;
$$;

-- Coach only: deletes the reported messages from the chat (for both members) and closes the report.
create function public.remove_reported_messages(report uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  rep public.chat_reports;
begin
  if not public.is_coach() then
    raise exception 'Only a coach can do this' using errcode = '42501';
  end if;
  select * into rep from public.chat_reports where id = report;
  if rep.id is null then
    raise exception 'That report is already closed';
  end if;
  delete from public.member_messages
  where sender_id = rep.reported_id
    and id in (select (e ->> 'id')::uuid from jsonb_array_elements(rep.messages) e);
  delete from public.chat_reports where id = report;
end;
$$;

-- Coach only: closes a report and leaves the messages as they are.
create function public.dismiss_chat_report(report uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_coach() then
    raise exception 'Only a coach can do this' using errcode = '42501';
  end if;
  delete from public.chat_reports where id = report;
end;
$$;

revoke all on function public.load_chat_reports(), public.remove_reported_messages(uuid), public.dismiss_chat_report(uuid) from public, anon;
grant execute on function public.load_chat_reports(), public.remove_reported_messages(uuid), public.dismiss_chat_report(uuid) to authenticated;

-- Removing a member now also deletes the private messages they sent, so the content goes with them.
-- Everything else is as in 20261215010000_moderation.sql.
create or replace function public.remove_member(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coach() then
    raise exception 'Only a coach can do this' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You cannot remove yourself';
  end if;
  if exists (select 1 from public.profiles where id = target and role = 'coach') then
    raise exception 'You cannot remove another coach';
  end if;
  delete from public.feed_posts where author_id = target;
  delete from public.feed_reactions where user_id = target;
  delete from public.member_messages where sender_id = target;
  delete from public.memberships where user_id = target;
  delete from public.push_tokens where user_id = target;
  insert into public.removed_members (user_id, removed_by) values (target, auth.uid())
  on conflict (user_id) do nothing;
end;
$$;

-- Push to the coaches when a chat is reported. The messages are never put in the push.
create function public.push_chat_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', 'A chat was reported', 'body', 'Open Chat to review it.',
      'sound', 'default', 'data', jsonb_build_object('kind', 'chat_report'))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      join public.profiles p on p.id = pt.user_id and p.role = 'coach'
      limit 100
    ) t
  ));
  return new;
end $$;
revoke execute on function public.push_chat_report() from public, anon, authenticated;
create trigger chat_report_push after insert on public.chat_reports
  for each row execute function public.push_chat_report();
