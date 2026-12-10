-- Each month Cher names the two sides, for example "Gratitude Within" and "Gratitude in Action".
alter table public.stacks
  add column inner_heading text check (char_length(inner_heading) <= 60),
  add column outer_heading text check (char_length(outer_heading) <= 60);

-- Reminders belong to the member, not to a month's tasks: three daily times that carry over
-- from month to month. (Replaces the per-task version; no real data is saved in it yet.)
drop table public.reminder_times;

create table public.reminder_times (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  slot text not null check (slot in ('morning', 'action', 'evening')),
  remind_at time not null,
  primary key (user_id, slot)
);

revoke all on public.reminder_times from anon, authenticated;
grant select, insert, update, delete on public.reminder_times to authenticated;
alter table public.reminder_times enable row level security;

create policy "own reminders" on public.reminder_times for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
