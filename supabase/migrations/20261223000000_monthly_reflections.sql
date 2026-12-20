-- Monthly Reflections: the last 5 days of every month.
-- Coach Cher writes the 5 prompts once (reflection_templates) and can reword a day for one month
-- (reflection_overrides). Until she saves a day, the app uses its own starting wording.
-- Members write a private answer for days 1 to 4 (reflection_entries). Day 5 is a celebration with no answer.
-- Answers are private to the member. Nobody else can read them, the coach included.
-- Sharing an answer posts a copy to the feed (feed_posts with source_task 'reflection-day-N').

create table public.reflection_templates (
  day smallint primary key check (day between 1 and 5),
  title text not null check (char_length(title) between 1 and 80),
  intro text not null check (char_length(intro) between 1 and 2000),
  prompt text not null default '' check (char_length(prompt) <= 1000),
  outro text not null default '' check (char_length(outro) <= 2000),
  updated_at timestamptz not null default now()
);

create table public.reflection_overrides (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  day smallint not null check (day between 1 and 5),
  title text not null check (char_length(title) between 1 and 80),
  intro text not null check (char_length(intro) between 1 and 2000),
  prompt text not null default '' check (char_length(prompt) <= 1000),
  outro text not null default '' check (char_length(outro) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (month, day)
);

create table public.reflection_entries (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  day smallint not null check (day between 1 and 4),
  body text not null check (char_length(body) between 1 and 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, month, day)
);

revoke all on public.reflection_templates, public.reflection_overrides, public.reflection_entries from anon, authenticated;
grant select, insert, update, delete on public.reflection_templates, public.reflection_overrides, public.reflection_entries to authenticated;

alter table public.reflection_templates enable row level security;
alter table public.reflection_overrides enable row level security;
alter table public.reflection_entries enable row level security;

-- Prompts: members with access read them, only the coach writes them.
create policy "members and coach read" on public.reflection_templates for select to authenticated
  using ((select public.has_access()) or (select public.is_coach()));
create policy "coach writes" on public.reflection_templates for all to authenticated
  using ((select public.is_coach())) with check ((select public.is_coach()));

create policy "members and coach read" on public.reflection_overrides for select to authenticated
  using ((select public.has_access()) or (select public.is_coach()));
create policy "coach writes" on public.reflection_overrides for all to authenticated
  using ((select public.is_coach())) with check ((select public.is_coach()));

-- Answers: the member's own, and nobody else's.
create policy "read own" on public.reflection_entries for select to authenticated
  using (user_id = (select auth.uid()));
create policy "add own" on public.reflection_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_access()));
create policy "update own" on public.reflection_entries for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.reflection_entries for delete to authenticated
  using (user_id = (select auth.uid()));
