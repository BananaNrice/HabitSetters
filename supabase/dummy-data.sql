-- HABITSETTERS dummy members for testing. Run in the Supabase SQL Editor AFTER the migrations
-- and after this month's stack exists (build it in the app, or run seed.sql).
-- Safe to run again: it removes the dummy people first and rebuilds them for today.
-- They are fake sign-ups (@dummy.habitsetters.test) and cannot log in. Your own account is untouched.
-- To remove them for good, run only:  delete from auth.users where email like '%@dummy.habitsetters.test';

do $$
declare
  this_stack uuid;
  first_day date := date_trunc('month', current_date)::date;
  last_day date := least(current_date, date_trunc('month', current_date)::date + 24);
  names text[] := array['Maya Reyes', 'Jamie Santos', 'Aisha Khan', 'Jordan Tan', 'Leo Cruz', 'Priya Nair'];
  emails text[] := array['maya', 'jamie', 'aisha', 'jordan', 'leo', 'priya'];
  -- Chance each past day is fully stacked, and what each person has done today.
  chances int[] := array[90, 75, 85, 50, 70, 40];
  inner_today boolean[] := array[true, true, true, false, true, false];
  outer_today boolean[] := array[true, false, true, false, true, false];
  notes text[] := array[
    'My sister called this morning just to say hi. I felt so loved.',
    'Grateful for the quiet hour before everyone woke up.',
    'Fresh coffee, sunshine on the balcony and a slow start.',
    'Thankful my team covered for me when I was running late.',
    'I noticed how kind the bus driver was today.',
    'A long walk with my dog cleared my head.'
  ];
  i int;
  uid uuid;
  d date;
  t record;
  done boolean;
  roll int;
  inner_one uuid;
begin
  select id into this_stack from public.stacks where month = first_day;
  if this_stack is null then
    raise exception 'There is no stack for this month yet. Build it in the app first, or run seed.sql.';
  end if;
  select id into inner_one from public.stack_tasks where stack_id = this_stack and side = 'inner' order by position limit 1;

  delete from auth.users where email like '%@dummy.habitsetters.test';

  for i in 1..6 loop
    uid := ('d0000000-0000-0000-0000-00000000000' || i)::uuid;

    -- The sign-up trigger creates the profile and the consent records.
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      emails[i] || '@dummy.habitsetters.test', '', now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('display_name', names[i], 'date_of_birth', '1990-05-05', 'accepted_terms', true, 'marketing', false),
      now(), now(), '', '', '', ''
    );

    insert into public.memberships (user_id, starts_on, ends_on)
    values (uid, current_date - 30, current_date + 335);

    for d in select g::date from generate_series(first_day, last_day, interval '1 day') g loop
      for t in select id, side from public.stack_tasks where stack_id = this_stack loop
        if d = current_date then
          done := case when t.side = 'inner' then inner_today[i] else outer_today[i] end;
        else
          roll := abs(hashtext(uid::text || d::text)) % 100;
          done := roll < chances[i] or (t.side = 'inner' and roll < chances[i] + 15);
        end if;
        if done then
          insert into public.check_ins (user_id, task_id, day) values (uid, t.id, d) on conflict do nothing;
        end if;
      end loop;
    end loop;
  end loop;

  -- Reflections: four today (two shared with the community, two private), plus two shared earlier.
  for i in 1..4 loop
    insert into public.journal_entries (user_id, task_id, day, body, shared_with_community)
    values (('d0000000-0000-0000-0000-00000000000' || i)::uuid, inner_one, current_date, notes[i], i <= 2)
    on conflict do nothing;
  end loop;
  insert into public.journal_entries (user_id, task_id, day, body, shared_with_community) values
    ('d0000000-0000-0000-0000-000000000001', inner_one, current_date - 1, notes[5], true),
    ('d0000000-0000-0000-0000-000000000003', inner_one, current_date - 1, notes[6], true)
  on conflict do nothing;

  -- Maya lets Coach Cher read her private reflections.
  insert into public.consent_events (user_id, kind, granted)
  values ('d0000000-0000-0000-0000-000000000001', 'coach_journal', true);
end $$;
