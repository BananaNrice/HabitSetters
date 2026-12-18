-- Profile photos. Each person uploads into their own folder of a private bucket; the app shows
-- them through short-lived signed links. Photos are cropped square and shrunk on the phone first.

alter table public.profiles add column avatar_path text
  check (avatar_path is null or (avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.jpg$' and split_part(avatar_path, '/', 1) = id::text));
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg']);

create policy "upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "remove own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- Everyone in the community can see profile photos, like names.
create policy "see avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_access() or public.is_coach()));

-- Photo paths for the people on screen, plus the coach. Members can't read other profiles directly,
-- so this is the one way in. Never someone the caller blocked.
create function public.avatars_for(ids uuid[])
returns table (id uuid, avatar_path text, is_coach boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not (public.has_access() or public.is_coach()) then
    raise exception 'No access' using errcode = '42501';
  end if;
  if coalesce(array_length(ids, 1), 0) > 200 then
    raise exception 'Too many people' using errcode = '22023';
  end if;
  return query
    select p.id, p.avatar_path, (p.role = 'coach')
    from public.profiles p
    where p.avatar_path is not null
      and (p.id = any(ids) or p.role = 'coach' or p.id = auth.uid())
      and not exists (select 1 from public.blocked_members b where b.blocker_id = auth.uid() and b.blocked_id = p.id);
end $$;
revoke all on function public.avatars_for(uuid[]) from public, anon;
grant execute on function public.avatars_for(uuid[]) to authenticated;
