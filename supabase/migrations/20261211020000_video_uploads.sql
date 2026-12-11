-- Videos uploaded from the coach's photo library, next to the existing video link.

alter table public.posts
  add column video_path text check (video_path is null or char_length(video_path) <= 300),
  add column video_name text check (video_name is null or char_length(video_name) <= 200);

-- Private bucket, 50 MB per video (the Supabase free plan's own limit is also 50 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 52428800, array['video/mp4', 'video/quicktime', 'video/x-m4v'])
on conflict (id) do nothing;

create policy "coach uploads videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_coach());
create policy "members read videos" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and public.has_access());
create policy "coach deletes videos" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.is_coach());
