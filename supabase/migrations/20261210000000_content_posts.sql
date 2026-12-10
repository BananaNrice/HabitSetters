-- Content posts: what the coach shares with members (a message, a video link, a PDF).

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 5000),
  video_url text check (video_url is null or (video_url ~* '^https://' and char_length(video_url) <= 500)),
  file_path text check (file_path is null or char_length(file_path) <= 300),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  created_at timestamptz not null default now()
);

revoke all on public.posts from anon, authenticated;
grant select, insert, update, delete on public.posts to authenticated;

alter table public.posts enable row level security;
create policy "members read" on public.posts for select to authenticated using (public.has_access());
create policy "coach writes" on public.posts for all to authenticated
  using (public.is_coach()) with check (public.is_coach());

-- Private bucket for the PDFs. 20 MB each; only coaches add or remove, members with access read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy "coach uploads resources" on storage.objects for insert to authenticated
  with check (bucket_id = 'resources' and public.is_coach());
create policy "members read resources" on storage.objects for select to authenticated
  using (bucket_id = 'resources' and public.has_access());
create policy "coach deletes resources" on storage.objects for delete to authenticated
  using (bucket_id = 'resources' and public.is_coach());
