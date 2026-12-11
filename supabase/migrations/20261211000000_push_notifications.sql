-- Push notifications: each phone's token, each member's choices, and server triggers that
-- send a push through Expo when the coach posts an announcement or a message is sent.

create extension if not exists pg_net with schema extensions;

create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index push_tokens_user on public.push_tokens (user_id);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  announcements boolean not null default true,
  messages boolean not null default true,
  updated_at timestamptz not null default now()
);

revoke all on public.push_tokens, public.notification_prefs from anon, authenticated;
grant select, insert, update, delete on public.notification_prefs to authenticated;
-- Tokens are only changed through the two functions below, so one phone can never keep
-- receiving a previous account's pushes.
alter table public.push_tokens enable row level security;
alter table public.notification_prefs enable row level security;
create policy "own prefs" on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create function public.register_push_token(new_token text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id) values (new_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
$$;
create function public.forget_push_token(old_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = old_token and user_id = auth.uid();
$$;
revoke execute on function public.register_push_token(text), public.forget_push_token(text) from public, anon;
grant execute on function public.register_push_token(text), public.forget_push_token(text) to authenticated;

-- Sends a batch of pushes (Expo accepts up to 100 per call). A failure here never blocks the
-- post or message itself. Only the triggers below can call it.
create function public.send_push(batch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if batch is null or jsonb_array_length(batch) = 0 then return; end if;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := batch,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  );
exception when others then
  null;
end $$;
revoke execute on function public.send_push(jsonb) from public, anon, authenticated;

-- A new announcement goes to members with an active membership who have not turned it off.
create function public.push_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', 'New announcement', 'body', left(new.body, 140),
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
  return new;
end $$;
revoke execute on function public.push_announcement() from public, anon, authenticated;
create trigger announcement_push after insert on public.announcements
  for each row execute function public.push_announcement();

-- A member's message goes to the coaches. A coach's message goes to that member.
-- The words of a message are never put in the push, so nothing private shows on a lock screen.
create function public.push_direct_message() returns trigger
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
      'data', jsonb_build_object('kind', 'message', 'to', case when from_member then 'coach' else 'member' end))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      join public.profiles p on p.id = pt.user_id
      left join public.notification_prefs n on n.user_id = pt.user_id
      where coalesce(n.messages, true)
        and ((from_member and p.role = 'coach') or (not from_member and pt.user_id = new.member_id))
      limit 100
    ) t
  ));
  return new;
end $$;
revoke execute on function public.push_direct_message() from public, anon, authenticated;
create trigger direct_message_push after insert on public.direct_messages
  for each row execute function public.push_direct_message();
