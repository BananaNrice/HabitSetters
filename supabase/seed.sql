-- HABITSETTERS starter content. Safe to run more than once.
-- Run in the Supabase SQL Editor AFTER the migrations. Adds the same three sample tasks
-- to each month listed below, until Coach Cher has a way to build stacks herself.

do $$
declare
  m date;
  s uuid;
begin
  foreach m in array array['2026-12-01', '2027-01-01', '2027-02-01']::date[] loop
    insert into public.stacks (month, topic, inner_heading, outer_heading)
    values (m, 'Gratitude', 'Gratitude Within', 'Gratitude in Action') on conflict (month) do nothing returning id into s;
    if s is not null then
      insert into public.stack_tasks (stack_id, side, position, when_label, title, detail) values
        (s, 'inner', 1, 'Morning', 'Morning gratitude', 'What are you grateful for this morning? Write it or add a photo.'),
        (s, 'inner', 2, 'Before bed', 'Evening gratitude', 'What are you grateful for tonight? Write it or add a photo.'),
        (s, 'outer', 1, 'By 12 p.m.', 'Gratitude in action', 'Thank one person with a letter, message or note');
    end if;
    s := null;
  end loop;
end $$;

-- Bring stacks seeded earlier up to date.
update public.stacks
  set topic = 'Gratitude', inner_heading = 'Gratitude Within', outer_heading = 'Gratitude in Action'
  where topic is null and month in ('2026-12-01', '2027-01-01', '2027-02-01');
update public.stack_tasks set detail = 'What are you grateful for this morning? Write it or add a photo.'
  where title = 'Morning gratitude' and detail = '3 things you’re grateful for';
update public.stack_tasks set detail = 'What are you grateful for tonight? Write it or add a photo.'
  where title = 'Evening gratitude' and detail = '3 more things before you sleep';

-- Testing only: give yourself a membership so you can check tasks off.
-- Replace the email with the one you signed up with, then run this by itself.
--
-- insert into public.memberships (user_id, starts_on, ends_on)
-- select id, current_date, current_date + 365 from auth.users where email = 'you@example.com'
-- on conflict (user_id) do update set ends_on = excluded.ends_on;

-- Make an account Coach Cher's (run once, with her real sign-up email). Needed to open "Build a monthly stack" in the app.
-- update public.profiles set role = 'coach' where id = (select id from auth.users where email = 'cher@example.com');
-- More admins later: run the same statement with their email. Any account with role 'coach' sees the admin view switch.
