-- Reflect days: the member's three reflection answers and the monthly check-in survey the coach reads.

create table public.reflection_answers (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  question smallint not null check (question between 1 and 3),
  body text not null check (char_length(body) between 1 and 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, month, question)
);

create table public.monthly_checkins (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  overall smallint not null check (overall between 1 and 5),
  effort text not null check (effort in ('easy', 'ok', 'hard')),
  reminders text not null check (reminders in ('yes', 'some', 'no')),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

revoke all on public.reflection_answers, public.monthly_checkins from anon, authenticated;
grant select, insert, update, delete on public.reflection_answers to authenticated;
grant select, insert, update on public.monthly_checkins to authenticated;

alter table public.reflection_answers enable row level security;
alter table public.monthly_checkins enable row level security;

-- Answers are private. A coach reads them only when the member turned on journal sharing.
create policy "read own or allowed coach" on public.reflection_answers for select to authenticated
  using (user_id = auth.uid() or (public.is_coach() and public.allows_coach_journal(user_id)));
create policy "add own" on public.reflection_answers for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy "update own" on public.reflection_answers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own" on public.reflection_answers for delete to authenticated
  using (user_id = auth.uid());

-- The check-in is written to be read by the coach, so every coach can read it.
create policy "read own or coach" on public.monthly_checkins for select to authenticated
  using (user_id = auth.uid() or public.is_coach());
create policy "add own" on public.monthly_checkins for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy "update own" on public.monthly_checkins for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
