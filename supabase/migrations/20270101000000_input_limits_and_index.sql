-- Launch-day hardening (Jan 1, 2027). Small and additive: nothing the app sends today is refused.
--
-- 1. The server checks the length of the last few text fields that had no limit. Every other text
--    field members or the coach can write already has one (see the earlier migrations).
--    The app's own limits are lower (time of day 20, task 80, details 200), so these only stop a
--    request made outside the app. Today's longest values are 10, 35 and 64 characters.
alter table public.stack_tasks
  add constraint stack_tasks_when_label_length check (char_length(when_label) <= 40),
  add constraint stack_tasks_title_length check (char_length(title) <= 120),
  add constraint stack_tasks_detail_length check (char_length(detail) <= 500);

-- A reflection photo's path already has to start with the member's own folder (the "add own" policy).
alter table public.reflection_photos
  add constraint reflection_photos_path_length check (char_length(path) <= 300);

-- 2. The one foreign key Supabase's performance check still lists without an index.
create index if not exists member_invites_invited_by on public.member_invites (invited_by);
