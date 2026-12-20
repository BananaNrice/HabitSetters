-- Nudges: the coach taps Nudge on a member who has not finished today's sets. The member gets
-- a push with the coach's short note, and the note also lands in their chat with the coach so
-- it is not lost. Only the coach can nudge, and each member gets at most one nudge a day.

create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  coach_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index nudges_member_time on public.nudges (member_id, created_at desc);
create index nudges_coach on public.nudges (coach_id);

-- Read by the coach only, to show who was nudged today. Written only by send_nudge below.
revoke all on public.nudges from anon, authenticated;
grant select on public.nudges to authenticated;
alter table public.nudges enable row level security;
create policy "coach reads nudges" on public.nudges for select to authenticated using ((select public.is_coach()));

-- The nudge's own push replaces the usual "Message from your coach" push, so the member is
-- not pinged twice for the same note.
create or replace function public.push_direct_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  from_member boolean := new.sender_id = new.member_id;
  member_name text;
begin
  if coalesce(current_setting('habitsetters.nudge', true), '') = 'on' then return new; end if;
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
revoke execute on function public.push_direct_message() from public, anon, authenticated;

create function public.send_nudge(target uuid, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  clean text := btrim(coalesce(note, ''));
begin
  if not public.is_coach() then
    raise exception 'Only the coach can send nudges' using errcode = '42501';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 280 then
    raise exception 'A nudge needs a short note (280 characters at most)' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = target and role = 'member') then
    raise exception 'That member was not found' using errcode = 'P0002';
  end if;

  -- One nudge per member per day. The lock stops two quick taps from both getting through.
  perform pg_advisory_xact_lock(hashtext('nudge:' || target::text));
  if exists (select 1 from public.nudges where member_id = target and created_at > now() - interval '20 hours') then
    raise exception 'Already nudged today' using errcode = 'P0001', hint = 'nudge_limit';
  end if;
  insert into public.nudges (member_id, coach_id) values (target, auth.uid());

  -- The note goes into the member's chat with the coach, without the usual message push.
  perform set_config('habitsetters.nudge', 'on', true);
  insert into public.direct_messages (member_id, sender_id, body) values (target, auth.uid(), clean);
  perform set_config('habitsetters.nudge', '', true);

  -- The push follows the member's "Messages" switch, and a tap opens the coach chat.
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', 'A nudge from your coach',
      'body', left(clean, 140),
      'sound', 'default',
      'data', jsonb_build_object('kind', 'message', 'to', 'member', 'peer', 'coach'))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      left join public.notification_prefs n on n.user_id = pt.user_id
      where pt.user_id = target and coalesce(n.messages, true)
      limit 100
    ) t
  ));
end $$;
revoke execute on function public.send_nudge(uuid, text) from public, anon;
grant execute on function public.send_nudge(uuid, text) to authenticated;
