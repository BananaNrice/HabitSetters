-- Moderation: a coach can remove a member from the community, and is pushed when a post is reported.
-- Run after 20261215000000_block_members.sql.

-- Who was removed, so a removed member cannot get back in by paying again.
create table public.removed_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  removed_at timestamptz not null default now(),
  removed_by uuid references public.profiles (id) on delete set null
);
revoke all on public.removed_members from anon, authenticated;
alter table public.removed_members enable row level security;
-- No direct access: the functions below are the only way in or out.

-- A removed member has no access, whatever their membership says.
create or replace function public.has_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_coach() or (
    not exists (select 1 from public.removed_members where user_id = auth.uid())
    and exists (
      select 1 from public.memberships
      where user_id = auth.uid() and current_date >= starts_on and current_date < ends_on
    )
  )
$$;

-- Coach only: removes the member's feed posts, ends their membership and blocks re-entry.
-- Their account and private journal are left alone; the member can still delete their own account.
create function public.remove_member(target uuid) returns void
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
  delete from public.memberships where user_id = target;
  delete from public.push_tokens where user_id = target;
  insert into public.removed_members (user_id, removed_by) values (target, auth.uid())
  on conflict (user_id) do nothing;
end;
$$;

-- Coach only: lets a removed member back in (their membership must be added again by hand).
create function public.restore_member(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coach() then
    raise exception 'Only a coach can do this' using errcode = '42501';
  end if;
  delete from public.removed_members where user_id = target;
end;
$$;
revoke all on function public.remove_member(uuid), public.restore_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid), public.restore_member(uuid) to authenticated;

-- Push to the coaches when a post is reported, so a report is seen within hours, not days.
-- The post's words are never put in the push.
create function public.push_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push((
    select coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', 'A post was reported', 'body', 'Open the feed to review it.',
      'sound', 'default', 'data', jsonb_build_object('kind', 'report'))), '[]'::jsonb)
    from (
      select pt.token from public.push_tokens pt
      join public.profiles p on p.id = pt.user_id and p.role = 'coach'
      limit 100
    ) t
  ));
  return new;
end $$;
revoke execute on function public.push_report() from public, anon, authenticated;
create trigger report_push after insert on public.feed_reports
  for each row execute function public.push_report();
