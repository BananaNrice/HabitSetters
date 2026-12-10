-- What the app saves per member beyond the first schema: onboarding flag, reminder times,
-- and which task a journal entry belongs to. Row Level Security stays on for everything.

alter table public.profiles add column onboarded boolean not null default false;
grant update (onboarded) on public.profiles to authenticated;

-- One reminder time per task per member. Saved now, used once push notifications are built.
create table public.reminder_times (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task_id uuid not null references public.stack_tasks (id) on delete cascade,
  remind_at time not null,
  primary key (user_id, task_id)
);

revoke all on public.reminder_times from anon, authenticated;
grant select, insert, update, delete on public.reminder_times to authenticated;
alter table public.reminder_times enable row level security;

create policy "own reminders" on public.reminder_times for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The app keeps one journal entry per task per day.
alter table public.journal_entries
  add column task_id uuid references public.stack_tasks (id) on delete cascade;
create unique index journal_entries_one_per_task_day
  on public.journal_entries (user_id, task_id, day);
