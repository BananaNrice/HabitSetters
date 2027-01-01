// Runs the real migration against an in-process Postgres, with a small stand-in for Supabase Auth.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const COACH = '00000000-0000-0000-0000-00000000000c';
const db = new PGlite();

async function as<T>(user: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated;`);
  try {
    return await run();
  } finally {
    await db.exec('reset role; reset request.jwt.claim.sub;');
  }
}

const count = async (sql: string) => (await db.query(sql)).rows.length;

const signUp = (id: string, name: string, dob: string, terms = true) =>
  db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [
    id,
    JSON.stringify({ display_name: name, date_of_birth: dob, accepted_terms: terms }),
  ]);

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    -- Small stand-in for Supabase Storage.
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema storage to authenticated;
    grant select, insert, delete on storage.objects to authenticated;
    alter table storage.objects enable row level security;
    -- Small stand-in for pg_net, which PGlite does not have. Push calls go nowhere.
    create schema extensions;
    create schema net;
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language sql as $$ select 0::bigint $$;
  `);
  for (const file of readdirSync('supabase/migrations').sort()) {
    const sql = readFileSync(`supabase/migrations/${file}`, 'utf8').replace(/^create extension if not exists pg_net[^;]*;/m, '');
    await db.exec(sql);
  }
  await signUp(A, 'Member A', '1990-01-01');
  await signUp(B, 'Member B', '1992-02-02');
  await signUp(COACH, 'Coach', '1985-03-03');
  await db.exec(`
    update public.profiles set role = 'coach' where id = '${COACH}';
    insert into public.memberships values ('${A}', current_date - 1, current_date + 365);
    insert into public.memberships values ('${B}', current_date - 1, current_date + 365);
    insert into public.journal_entries (user_id, day, body) values ('${B}', current_date, 'private');
    insert into public.direct_messages (member_id, sender_id, body) values ('${B}', '${B}', 'hello');
  `);
});

test('member A cannot read member B data', async () => {
  await as(A, async () => {
    assert.equal(await count(`select 1 from public.profiles where id = '${B}'`), 0);
    assert.equal(await count('select 1 from public.journal_entries'), 0);
    assert.equal(await count('select 1 from public.direct_messages'), 0);
    assert.equal(await count(`select 1 from public.consent_events where user_id = '${B}'`), 0);
  });
});

test('member A cannot act as member B', async () => {
  await as(A, async () => {
    await assert.rejects(db.query(`insert into public.direct_messages (member_id, body) values ('${B}', 'x')`));
    await assert.rejects(db.query(`insert into public.consent_events (user_id, kind, granted) values ('${B}', 'birthday', true)`));
  });
});

test('members cannot make themselves coach or grant themselves membership', async () => {
  await as(A, async () => {
    await assert.rejects(db.query(`update public.profiles set role = 'coach' where id = '${A}'`));
    await assert.rejects(db.query(`insert into public.memberships values ('${A}', current_date, current_date + 9999)`));
    await assert.rejects(db.query(`insert into public.announcements (body) values ('fake')`));
  });
});

test('coach never reads a private journal, even with an old opt-in', async () => {
  const read = () => as(COACH, () => count('select 1 from public.journal_entries'));
  assert.equal(await read(), 0);
  // A choice saved by an older version of the app no longer grants anything.
  await as(B, () => db.query(`insert into public.consent_events (user_id, kind, granted) values ('${B}', 'coach_journal', true)`));
  assert.equal(await read(), 0);
  // Shared to the feed, it is visible like any other shared post.
  await db.query(`update public.journal_entries set shared_with_community = true where user_id = '${B}'`);
  assert.equal(await read(), 1);
  await db.query(`update public.journal_entries set shared_with_community = false where user_id = '${B}'`);
});

test('sign-up refuses under 18 and missing terms', async () => {
  const lastYear = `${new Date().getFullYear() - 1}-01-01`;
  await assert.rejects(signUp('00000000-0000-0000-0000-00000000000d', 'Kid', lastYear), /18 or older/);
  await assert.rejects(signUp('00000000-0000-0000-0000-00000000000e', 'No', '1990-01-01', false), /Terms/);
});

test('signed-out visitors can read nothing', async () => {
  await db.exec('set role anon');
  await assert.rejects(db.query('select 1 from public.profiles'));
  await db.exec('reset role');
});

test('deleting an account removes only that member', async () => {
  await as(B, () => db.query('select public.delete_my_account()'));
  assert.equal(await count(`select 1 from public.journal_entries where user_id = '${B}'`), 0);
  assert.equal(await count(`select 1 from public.direct_messages where member_id = '${B}'`), 0);
  assert.equal(await count('select 1 from public.profiles'), 2);
});

test('seed adds each month once and can be run again', async () => {
  const seed = readFileSync('supabase/seed.sql', 'utf8');
  await db.exec(seed);
  await db.exec(seed);
  assert.equal(await count('select 1 from public.stacks'), 3);
  assert.equal(await count('select 1 from public.stack_tasks'), 9);
  assert.equal(await count(`select 1 from public.stacks where inner_heading = 'Gratitude Within' and outer_heading = 'Gratitude in Action'`), 3);
});

test('members save reminders, journal entries and onboarding for themselves only', async () => {
  const task = (await db.query<{ id: string }>('select id from public.stack_tasks limit 1')).rows[0].id;
  await as(A, async () => {
    await db.query(`insert into public.reminder_times (slot, remind_at) values ('morning', $1)`, ['07:30']);
    await assert.rejects(db.query(`insert into public.reminder_times (slot, remind_at) values ('lunch', $1)`, ['12:00']));
    await db.query('update public.profiles set onboarded = true where id = $1', [A]);
    await db.query('insert into public.journal_entries (day, body, task_id) values (current_date, $1, $2)', ['one', task]);
    // One entry per task per day: a second insert must fail, an update must work.
    await assert.rejects(
      db.query('insert into public.journal_entries (day, body, task_id) values (current_date, $1, $2)', ['two', task]),
    );
    await db.query('update public.journal_entries set body = $1 where task_id = $2', ['edited', task]);
    assert.equal(await count('select 1 from public.reminder_times'), 1);
  });
  await as(COACH, async () => {
    assert.equal(await count('select 1 from public.reminder_times'), 0);
    assert.equal(await count(`select 1 from public.journal_entries where body = 'edited'`), 0);
    await assert.rejects(db.query(`insert into public.reminder_times (user_id, slot, remind_at) values ($1, 'evening', $2)`, [A, '08:00']));
  });
});

// Reflections, sharing, community feed and moderation ---------------------------------------

const D = '00000000-0000-0000-0000-00000000000d'; // member
const E = '00000000-0000-0000-0000-00000000000e'; // signed up, no membership
const F = '00000000-0000-0000-0000-00000000000f'; // second member (B was deleted by an earlier test)

test('sharing: a shared reflection with photos reaches other members, a private one does not', async () => {
  await signUp(D, 'Member D', '1991-01-01');
  await signUp(E, 'Member E', '1993-03-03');
  await signUp(F, 'Member F', '1994-04-04');
  await db.exec(`insert into public.memberships values ('${F}', current_date - 1, current_date + 365)`);
  await db.exec(`insert into public.memberships values ('${D}', current_date - 1, current_date + 365)`);
  const task = (await db.query<{ id: string }>('select id from public.stack_tasks limit 1')).rows[0].id;
  const [shared, hidden] = await as(A, async () => {
    const one = await db.query<{ id: string }>(
      `insert into public.journal_entries (day, body, task_id, shared_with_community)
       values (current_date - 3, 'grateful', $1, true) returning id`, [task]);
    const two = await db.query<{ id: string }>(
      `insert into public.journal_entries (day, body, task_id) values (current_date - 4, 'secret', $1) returning id`, [task]);
    for (const [entry, n] of [[one.rows[0].id, 1], [two.rows[0].id, 1]] as const) {
      await db.query('insert into public.reflection_photos (entry_id, path, position) values ($1, $2, $3)', [entry, `${A}/${entry}/${n}.jpg`, n]);
    }
    return [one.rows[0].id, two.rows[0].id];
  });

  await as(F, async () => {
    const feed = (await db.query<{ entry_id: string; author_name: string; photo_paths: string[]; topic: string | null }>('select * from public.community_feed()')).rows;
    assert.equal(feed.length, 1);
    assert.equal(feed[0].entry_id, shared);
    assert.equal(feed[0].author_name, 'Member A');
    assert.equal(feed[0].photo_paths.length, 1);
    assert.equal(await count(`select 1 from public.reflection_photos where entry_id = '${hidden}'`), 0);
    assert.equal(await count(`select 1 from public.journal_entries where id = '${hidden}'`), 0);
    // A member cannot read another member's profile, only the name through the feed.
    assert.equal(await count(`select 1 from public.profiles where id = '${A}'`), 0);
  });
  await as(E, async () => {
    assert.equal(await count('select 1 from public.community_feed()'), 0); // no membership
    assert.equal(await count(`select 1 from public.journal_entries where id = '${shared}'`), 0);
  });
  assert.ok((await db.query<{ shared_at: string | null }>(`select shared_at from public.journal_entries where id = '${shared}'`)).rows[0].shared_at);
  assert.equal((await db.query<{ shared_at: string | null }>(`select shared_at from public.journal_entries where id = '${hidden}'`)).rows[0].shared_at, null);
});

test('photos: at most 4 per reflection, only into your own folder, files readable only when allowed', async () => {
  const entry = (await db.query<{ id: string }>(`select id from public.journal_entries where body = 'grateful'`)).rows[0].id;
  await as(A, async () => {
    for (const n of [2, 3, 4]) {
      await db.query('insert into public.reflection_photos (entry_id, path, position) values ($1, $2, $3)', [entry, `${A}/${entry}/${n}.jpg`, n]);
    }
    await assert.rejects(db.query('insert into public.reflection_photos (entry_id, path, position) values ($1, $2, 5)', [entry, `${A}/${entry}/5.jpg`]));
    await db.query(`insert into storage.objects (bucket_id, name) values ('reflection-photos', $1)`, [`${A}/${entry}/1.jpg`]);
    await assert.rejects(db.query(`insert into storage.objects (bucket_id, name) values ('reflection-photos', $1)`, [`${F}/${entry}/9.jpg`]));
    await assert.rejects(db.query('insert into public.reflection_photos (entry_id, path, position) values ($1, $2, 1)', [entry, `${F}/x.jpg`]));
  });
  const privateEntry = (await db.query<{ id: string }>(`select id from public.journal_entries where body = 'secret'`)).rows[0].id;
  await db.query(`insert into storage.objects (bucket_id, name) values ('reflection-photos', $1)`, [`${A}/${privateEntry}/1.jpg`]);
  await as(F, async () => {
    assert.equal(await count(`select 1 from storage.objects where name = '${A}/${entry}/1.jpg'`), 1); // shared
    assert.equal(await count(`select 1 from storage.objects where name = '${A}/${privateEntry}/1.jpg'`), 0); // private
  });
  await as(COACH, async () => {
    assert.equal(await count(`select 1 from storage.objects where name = '${A}/${privateEntry}/1.jpg'`), 0); // no opt-in
  });
});

test('cheers, reports and blocks', async () => {
  const entry = (await db.query<{ id: string }>(`select id from public.journal_entries where body = 'grateful'`)).rows[0].id;
  const secret = (await db.query<{ id: string }>(`select id from public.journal_entries where body = 'secret'`)).rows[0].id;
  await as(F, async () => {
    await db.query('insert into public.cheers (entry_id) values ($1)', [entry]);
    await assert.rejects(db.query('insert into public.cheers (entry_id) values ($1)', [secret])); // not visible
    const row = (await db.query<{ cheers: string; cheered: boolean }>('select * from public.community_feed()')).rows[0];
    assert.equal(Number(row.cheers), 1);
    assert.equal(row.cheered, true);
    await db.query(`insert into public.reports (entry_id, author_id, reason) values ($1, $2, 'inappropriate')`, [entry, A]);
    await assert.rejects(db.query(`insert into public.reports (entry_id, author_id, reason) values ($1, $2, 'spam')`, [entry, A])); // once each
  });
  await as(D, async () => {
    assert.equal(await count('select 1 from public.reports'), 0); // not theirs
    await assert.rejects(db.query(`insert into public.reports (entry_id, author_id, reason) values ($1, $2, 'spam')`, [entry, F])); // wrong author
  });
  await as(COACH, async () => assert.equal(await count('select 1 from public.reports'), 1));

  // Blocking hides posts both ways.
  await as(F, async () => {
    await db.query('insert into public.blocks (blocked_id) values ($1)', [A]);
    assert.equal(await count('select 1 from public.community_feed()'), 0);
    assert.equal(await count(`select 1 from public.journal_entries where id = '${entry}'`), 0);
  });
  await as(A, async () => {
    await db.query(`insert into public.journal_entries (day, body, shared_with_community) values (current_date - 8, 'from A', true)`);
  });
  await as(F, async () => {
    await db.query(`insert into public.journal_entries (day, body, shared_with_community) values (current_date - 9, 'from F', true)`);
  });
  await as(A, async () => {
    const names = (await db.query<{ author_name: string }>('select * from public.community_feed()')).rows.map((r) => r.author_name);
    assert.ok(!names.includes('Member F'));
  });
  await as(F, async () => {
    await assert.rejects(db.query('insert into public.blocks (blocked_id) values ($1)', [F])); // not yourself
    await db.query('delete from public.blocks where blocked_id = $1', [A]);
    assert.ok((await count('select 1 from public.community_feed()')) >= 2);
  });
});

test('the coach can take a post down, members cannot', async () => {
  const entry = (await db.query<{ id: string }>(`select id from public.journal_entries where body = 'grateful'`)).rows[0].id;
  await as(F, async () => {
    await assert.rejects(db.query('select public.coach_unshare($1)', [entry]));
  });
  await as(COACH, async () => {
    await db.query('select public.coach_unshare($1)', [entry]);
    assert.equal(await count(`select 1 from public.reports where status = 'open'`), 0);
    await db.query(`update public.reports set status = 'resolved'`);
  });
  await as(F, async () => {
    const ids = (await db.query<{ entry_id: string }>('select entry_id from public.community_feed()')).rows.map((r) => r.entry_id);
    assert.ok(!ids.includes(entry));
    // Only the coach can change a report: a member's update matches no rows.
    assert.equal((await db.query(`update public.reports set status = 'open' returning id`)).rows.length, 0);
  });
  await as(A, async () => {
    // The member keeps their copy.
    assert.equal(await count(`select 1 from public.journal_entries where id = '${entry}'`), 1);
  });
});

test('stack builder: only the coach can save a month, and re-saving keeps task ids', async () => {
  const month = '2027-06-01';
  const save = (topic: string) =>
    db.query<{ id: string }>(
      `insert into public.stacks (month, topic, inner_heading, outer_heading) values ($1, $2, 'In', 'Out')
       on conflict (month) do update set topic = excluded.topic returning id`,
      [month, topic],
    );
  const addTask = (stack: string, position: number, title: string) =>
    db.query(
      `insert into public.stack_tasks (stack_id, side, position, when_label, title, detail)
       values ($1, 'inner', $2, 'Morning', $3, '')
       on conflict (stack_id, side, position) do update set title = excluded.title`,
      [stack, position, title],
    );
  // A member's save changes nothing.
  await as(D, async () => {
    await assert.rejects(save('Sneaky'));
  });
  const { stackId, firstId } = await as(COACH, async () => {
    const stack = (await save('Joy')).rows[0].id;
    await addTask(stack, 1, 'One');
    await addTask(stack, 2, 'Two');
    const first = (await db.query<{ id: string }>('select id from public.stack_tasks where stack_id = $1 and position = 1', [stack])).rows[0].id;
    await save('Joy 2');
    await addTask(stack, 1, 'One edited');
    await db.query(`delete from public.stack_tasks where stack_id = $1 and side = 'inner' and position > 1`, [stack]);
    return { stackId: stack, firstId: first };
  });
  const rows = (await db.query<{ id: string; title: string }>('select id, title from public.stack_tasks where stack_id = $1', [stackId])).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, firstId);
  assert.equal(rows[0].title, 'One edited');
  // Members with access can read the new month.
  await as(D, async () => {
    assert.equal(await count(`select 1 from public.stacks where month = '${month}'`), 1);
  });
});

test('dummy data script builds six members and can be run twice', async () => {
  await db.exec(`
    alter table auth.users add column instance_id uuid, add column aud text, add column role text, add column email text,
      add column encrypted_password text, add column email_confirmed_at timestamptz, add column raw_app_meta_data jsonb,
      add column created_at timestamptz, add column updated_at timestamptz, add column confirmation_token text,
      add column recovery_token text, add column email_change_token_new text, add column email_change text;
  `);
  // The script needs a stack for the current month.
  await db.exec(`
    with s as (
      insert into public.stacks (month, topic, inner_heading, outer_heading)
      values (date_trunc('month', current_date)::date, 'Gratitude', 'Within', 'In Action')
      on conflict (month) do update set topic = excluded.topic returning id)
    insert into public.stack_tasks (stack_id, side, position, when_label, title)
    select s.id, v.side, v.position, 'Morning', 'Task' from s, (values ('inner', 1), ('inner', 2), ('outer', 1)) as v(side, position)
    on conflict do nothing;
  `);
  const script = readFileSync('supabase/dummy-data.sql', 'utf8');
  await db.exec(script);
  await db.exec(script);
  const dummies = `select 1 from auth.users where email like '%@dummy.habitsetters.test'`;
  assert.equal(await count(dummies), 6);
  assert.equal(await count(`select 1 from public.profiles where display_name = 'Maya Reyes'`), 1);
  assert.equal(await count(`select 1 from public.memberships where user_id::text like 'd0000000%'`), 6);
  assert.ok((await count(`select 1 from public.check_ins where user_id::text like 'd0000000%'`)) > 6);
  assert.equal(await count(`select 1 from public.journal_entries where user_id::text like 'd0000000%' and day = current_date`), 4);
  assert.equal(await count(`select 1 from public.journal_entries where user_id::text like 'd0000000%' and shared_with_community and shared_at is not null`), 4);
  // Removing them leaves nothing behind.
  await db.exec(`delete from auth.users where email like '%@dummy.habitsetters.test'`);
  assert.equal(await count(`select 1 from public.check_ins where user_id::text like 'd0000000%'`), 0);
});

test('members can message each other privately, never someone blocked, and the coach is listed last', async () => {
  const [M1, M2, M3] = ['00000000-0000-0000-0000-00000000001a', '00000000-0000-0000-0000-00000000001b', '00000000-0000-0000-0000-00000000001c'];
  for (const [id, name] of [[M1, 'Chat One'], [M2, 'Chat Two'], [M3, 'Chat Three']]) {
    await signUp(id, name, '1990-05-05');
    await db.exec(`insert into public.memberships values ('${id}', current_date - 1, current_date + 365)`);
  }

  await as(M1, async () => {
    const people = (await db.query<{ id: string; is_coach: boolean }>('select id, is_coach from public.community_members()')).rows;
    assert.ok(!people.some((p) => p.id === M1));
    assert.ok(people.some((p) => p.id === M2) && people.some((p) => p.id === M3));
    assert.ok(!people.some((p) => p.id === E), 'someone without a membership is not listed');
    assert.equal(people[people.length - 1].id, COACH);
    assert.equal(people[people.length - 1].is_coach, true);
    await db.query('select public.send_member_message($1, $2)', [M2, 'hi two']);
    // Only through the function, never straight into the table, and never to the coach, yourself or a non-member.
    await assert.rejects(db.query(`insert into public.member_messages (sender_id, recipient_id, body) values ('${M1}', '${M2}', 'x')`));
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [COACH, 'x']));
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [M1, 'x']));
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [E, 'x']));
  });
  await as(M2, async () => {
    assert.equal(await count('select 1 from public.member_messages'), 1);
    const chats = (await db.query<{ other_id: string; last_body: string }>('select other_id, last_body from public.member_conversations()')).rows;
    assert.deepEqual(chats.map((c) => [c.other_id, c.last_body]), [[M1, 'hi two']]);
  });
  await as(M3, async () => {
    assert.equal(await count('select 1 from public.member_messages'), 0);
    assert.equal((await db.query('select 1 from public.member_conversations()')).rows.length, 0);
  });
  await as(COACH, async () => {
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [M1, 'x']));
    // Chats between two members are private to them: the coach can't read them.
    assert.equal(await count('select 1 from public.member_messages'), 0);
  });

  // Once M2 blocks M1, neither can message the other and they leave each other's lists.
  await as(M2, () => db.query('select public.block_member($1)', [M1]));
  await as(M1, async () => {
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [M2, 'again']));
    assert.equal(await count(`select 1 from public.community_members() where id = '${M2}'`), 0);
    assert.equal((await db.query('select 1 from public.member_conversations()')).rows.length, 0);
  });
  await as(M2, async () => {
    await assert.rejects(db.query('select public.send_member_message($1, $2)', [M1, 'x']));
  });

  await db.exec(`delete from auth.users where id in ('${M1}', '${M2}', '${M3}')`);
  assert.equal(await count('select 1 from public.member_messages'), 0);
});

test('a hidden account (App Review) is left out of the people members can chat with, and members cannot hide themselves', async () => {
  const [H1, H2] = ['00000000-0000-0000-0000-00000000005a', '00000000-0000-0000-0000-00000000005b'];
  await signUp(H1, 'Visible Member', '1990-08-08');
  await signUp(H2, 'App Review Member', '1990-08-08');
  await db.exec(`
    insert into public.memberships values ('${H1}', current_date - 1, current_date + 365);
    insert into public.memberships values ('${H2}', current_date - 1, current_date + 365);
    update public.profiles set hidden = true where id = '${H2}';
  `);
  await as(H1, async () => {
    assert.equal(await count(`select 1 from public.community_members() where id = '${H2}'`), 0);
    assert.equal(await count(`select 1 from public.community_members() where id = '${COACH}'`), 1);
    await assert.rejects(db.query(`update public.profiles set hidden = true where id = '${H1}'`));
  });
  await as(H2, async () => {
    // The hidden account itself still works and still sees the others.
    assert.equal(await count(`select 1 from public.community_members() where id = '${H1}'`), 1);
  });
  await db.exec(`delete from auth.users where id in ('${H1}', '${H2}')`);
});

test('chat reports: a member reports what was sent to them, only the coach sees it and can act', async () => {
  const [R1, R2, R3] = ['00000000-0000-0000-0000-00000000004a', '00000000-0000-0000-0000-00000000004b', '00000000-0000-0000-0000-00000000004c'];
  for (const [id, name] of [[R1, 'Report One'], [R2, 'Report Two'], [R3, 'Report Three']]) {
    await signUp(id, name, '1990-07-07');
    await db.exec(`insert into public.memberships values ('${id}', current_date - 1, current_date + 365)`);
  }
  // R2 sends R1 two messages; R1 answers once.
  const rude = await as(R2, async () => {
    await db.query('select public.send_member_message($1, $2)', [R1, 'first']);
    return (await db.query<{ id: string }>('select public.send_member_message($1, $2) as id', [R1, 'rude'])).rows[0].id;
  });
  const mine = await as(R1, async () => (await db.query<{ id: string }>('select public.send_member_message($1, $2) as id', [R2, 'please stop'])).rows[0].id);

  await as(R1, async () => {
    // One message they sent you, or their latest messages to you. Never your own message.
    await db.query('select public.report_member_chat($1, $2)', [R2, rude]);
    await db.query('select public.report_member_chat($1)', [R2]);
    await assert.rejects(db.query('select public.report_member_chat($1, $2)', [R2, mine]));
    // Not yourself, not the coach, not someone you never chatted with.
    await assert.rejects(db.query('select public.report_member_chat($1)', [R1]));
    await assert.rejects(db.query('select public.report_member_chat($1)', [COACH]));
    await assert.rejects(db.query('select public.report_member_chat($1)', [R3]));
    // Reports are not readable or writable directly, and only the coach can list or act on them.
    await assert.rejects(db.query('select 1 from public.chat_reports'));
    await assert.rejects(db.query(`insert into public.chat_reports (reported_id) values ('${R2}')`));
    await assert.rejects(db.query('select * from public.load_chat_reports()'));
  });

  const reports = await as(COACH, async () =>
    (await db.query<{ id: string; reported_id: string; messages: { id: string; body: string }[] }>('select * from public.load_chat_reports()')).rows.filter((r) => r.reported_id === R2),
  );
  assert.equal(reports.length, 2);
  const bodies = reports.map((r) => r.messages.map((m) => m.body).join(',')).sort();
  assert.deepEqual(bodies, ['rude', 'rude,first']);
  // The coach still can't read the chat itself.
  await as(COACH, async () => assert.equal(await count('select 1 from public.member_messages'), 0));

  // Deleting the reported messages removes them for both members and closes that report.
  const single = reports.find((r) => r.messages.length === 1)!;
  await as(R2, () => assert.rejects(db.query('select public.remove_reported_messages($1)', [single.id])));
  await as(COACH, () => db.query('select public.remove_reported_messages($1)', [single.id]));
  await as(R1, async () => {
    const left = (await db.query<{ body: string }>('select body from public.member_messages order by created_at')).rows.map((r) => r.body);
    assert.deepEqual(left, ['first', 'please stop']);
  });

  // Removing the member deletes the messages they sent; the reporter's own messages stay.
  const other = reports.find((r) => r.id !== single.id)!;
  await as(COACH, async () => {
    await db.query('select public.remove_member($1)', [R2]);
    const row = (await db.query<{ reported_removed: boolean }>('select reported_removed from public.load_chat_reports() where id = $1', [other.id])).rows[0];
    assert.equal(row.reported_removed, true);
    await db.query('select public.dismiss_chat_report($1)', [other.id]);
    assert.equal(await count(`select 1 from public.load_chat_reports() where reported_id = '${R2}'`), 0);
  });
  await as(R1, async () => {
    const left = (await db.query<{ body: string }>('select body from public.member_messages')).rows.map((r) => r.body);
    assert.deepEqual(left, ['please stop']);
  });

  await db.exec(`delete from auth.users where id in ('${R1}', '${R2}', '${R3}')`);
});

test('chat attachments: only the two people open a file, the coach only once it is reported', async () => {
  const [T1, T2, T3] = ['00000000-0000-0000-0000-00000000005a', '00000000-0000-0000-0000-00000000005b', '00000000-0000-0000-0000-00000000005c'];
  for (const [id, name] of [[T1, 'File One'], [T2, 'File Two'], [T3, 'File Three']]) {
    await signUp(id, name, '1990-08-08');
    await db.exec(`insert into public.memberships values ('${id}', current_date - 1, current_date + 365)`);
  }
  const photo = `${T2}/abcdef123456.jpg`;
  const pdf = `${T2}/pdf0000000001.pdf`;
  const send = (to: string, body: string, path: string | null, kind: string | null, name: string | null, type: string | null, size: number | null) =>
    db.query<{ id: string }>('select public.send_member_message($1, $2, $3, $4, $5, $6, $7) as id', [to, body, path, kind, name, type, size]);

  const photoId = await as(T2, async () => {
    // Files go only into your own folder.
    await db.query(`insert into storage.objects (bucket_id, name) values ('chat', $1), ('chat', $2)`, [photo, pdf]);
    await assert.rejects(db.query(`insert into storage.objects (bucket_id, name) values ('chat', $1)`, [`${T1}/zzzzzz999999.jpg`]));
    // A photo with no words, and a PDF with words.
    const id = (await send(T1, '', photo, 'photo', 'photo.jpg', 'image/jpeg', 120000)).rows[0].id;
    await send(T1, 'the plan', pdf, 'file', 'Plan.pdf', 'application/pdf', 300000);
    // Not someone else's file, not a type we don't take, not over 10 MB, not empty.
    await assert.rejects(send(T1, '', `${T1}/stolen000001.jpg`, 'photo', 'x.jpg', 'image/jpeg', 100));
    await assert.rejects(send(T1, '', `${T2}/script000001.exe`, 'file', 'x.exe', 'application/octet-stream', 100));
    await assert.rejects(send(T1, '', `${T2}/big000000001.pdf`, 'file', 'big.pdf', 'application/pdf', 10485761));
    await assert.rejects(send(T1, '   ', null, null, null, null, null));
    // The same file can't go into a second message.
    await assert.rejects(send(T3, '', photo, 'photo', 'photo.jpg', 'image/jpeg', 120000));
    return id;
  });

  await as(T1, async () => {
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat' and name in ('${photo}', '${pdf}')`), 2);
    const chats = (await db.query<{ last_body: string }>(`select last_body from public.member_conversations() where other_id = '${T2}'`)).rows;
    assert.deepEqual(chats.map((c) => c.last_body), ['the plan']);
  });
  await as(T3, async () => assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat'`), 0));
  await as(COACH, async () => assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat' and name = '${photo}'`), 0));

  // Once T1 reports the photo, the coach can open it, and only that one.
  await as(T1, () => db.query('select public.report_member_chat($1, $2)', [T2, photoId]));
  await as(COACH, async () => {
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat' and name = '${photo}'`), 1);
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat' and name = '${pdf}'`), 0);
    const report = (await db.query<{ messages: { attachment_path: string; attachment_kind: string }[] }>(`select messages from public.load_chat_reports() where reported_id = '${T2}'`)).rows[0];
    assert.equal(report.messages[0].attachment_path, photo);
    assert.equal(report.messages[0].attachment_kind, 'photo');
  });

  // The coach chat takes attachments too: the member and the coach open them, nobody else.
  const coachFile = `${T3}/coachfile0001.pdf`;
  await as(T3, async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('chat', $1)`, [coachFile]);
    await db.query(`insert into public.direct_messages (member_id, body, attachment_path, attachment_kind, attachment_name, attachment_type, attachment_size) values ($1, '', $2, 'file', 'Notes.pdf', 'application/pdf', 5000)`, [T3, coachFile]);
  });
  await as(COACH, async () => {
    assert.equal(await count(`select 1 from storage.objects where name = '${coachFile}'`), 1);
    const inbox = (await db.query<{ last_body: string }>(`select last_body from public.coach_inbox() where member_id = '${T3}'`)).rows;
    assert.deepEqual(inbox.map((r) => r.last_body), ['Sent a file']);
  });
  await as(T1, async () => assert.equal(await count(`select 1 from storage.objects where name = '${coachFile}'`), 0));

  // Removing T2 deletes the messages they sent; the coach can then clear their left-over files.
  await as(COACH, async () => {
    await db.query('select public.remove_member($1)', [T2]);
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'chat' and name = '${pdf}'`), 1);
    await db.query(`delete from storage.objects where bucket_id = 'chat' and name = $1`, [pdf]);
    // Files still in the coach chat are not left-overs.
    assert.equal(await count(`select 1 from public.direct_messages where attachment_path = '${coachFile}'`), 1);
  });
  await as(T2, async () => assert.equal((await db.query<{ r: boolean }>('select public.am_i_removed() as r')).rows[0].r, true));
  await as(T1, async () => assert.equal((await db.query<{ r: boolean }>('select public.am_i_removed() as r')).rows[0].r, false));

  await db.exec(`delete from storage.objects where bucket_id = 'chat'; delete from public.chat_reports where reported_id = '${T2}'; delete from auth.users where id in ('${T1}', '${T2}', '${T3}')`);
});

test('one chat per pair: read state, Seen and the coach inbox', async () => {
  const [P1, P2, P3] = ['00000000-0000-0000-0000-00000000002a', '00000000-0000-0000-0000-00000000002b', '00000000-0000-0000-0000-00000000002c'];
  for (const [id, name] of [[P1, 'Pair One'], [P2, 'Pair Two'], [P3, 'Pair Three']]) {
    await signUp(id, name, '1990-06-06');
    await db.exec(`insert into public.memberships values ('${id}', current_date - 1, current_date + 365)`);
  }
  const pair = `m:${[P1, P2].sort().join(':')}`;

  // P1 writes to the coach and to P2.
  await as(P1, async () => {
    await db.query(`insert into public.direct_messages (member_id, body) values ('${P1}', 'hi coach')`);
    await db.query('select public.send_member_message($1, $2)', [P2, 'hi two']);
    await db.query('select public.mark_chat_read($1)', [`c:${P1}`]);
    // Never someone else's thread, and nothing written straight into the table.
    await assert.rejects(db.query('select public.mark_chat_read($1)', [`c:${P3}`]));
    await assert.rejects(db.query(`insert into public.chat_reads (thread) values ('c:${P1}')`));
    // Members cannot use the coach inbox.
    await assert.rejects(db.query('select * from public.coach_inbox()'));
    const mine = (await db.query<{ other_id: string; last_from_me: boolean }>('select other_id, last_from_me from public.member_conversations()')).rows;
    assert.deepEqual(mine.map((r) => [r.other_id, r.last_from_me]), [[P2, true]]);
  });

  // P2 reads the chat; P1 can then see that, P3 cannot.
  await as(P2, async () => {
    const theirs = (await db.query<{ last_from_me: boolean }>('select last_from_me from public.member_conversations()')).rows;
    assert.deepEqual(theirs.map((r) => r.last_from_me), [false]);
    await db.query('select public.mark_chat_read($1)', [pair]);
  });
  await as(P1, async () => {
    assert.equal(await count(`select 1 from public.chat_reads where thread = '${pair}' and user_id = '${P2}'`), 1);
  });
  await as(P3, async () => {
    assert.equal(await count('select 1 from public.chat_reads'), 0);
    await assert.rejects(db.query('select public.mark_chat_read($1)', [pair]));
  });

  // The coach sees one row per member, whichever view the app shows, and can mark it read.
  await as(COACH, async () => {
    const inbox = (await db.query<{ member_id: string; last_body: string; last_from_member: boolean }>(
      'select member_id, last_body, last_from_member from public.coach_inbox()',
    )).rows;
    const row = inbox.find((r) => r.member_id === P1);
    assert.ok(row);
    assert.equal(row.last_body, 'hi coach');
    assert.equal(row.last_from_member, true);
    assert.equal(inbox.filter((r) => r.member_id === P1).length, 1);
    await db.query(`insert into public.direct_messages (member_id, body) values ('${P1}', 'hi back')`);
    await db.query('select public.mark_chat_read($1)', [`c:${P1}`]);
    const after = (await db.query<{ last_from_member: boolean }>(`select last_from_member from public.coach_inbox() where member_id = '${P1}'`)).rows;
    assert.deepEqual(after.map((r) => r.last_from_member), [false]);
  });
  // The member sees the coach's read time in their own chat with the coach.
  await as(P1, async () => {
    assert.equal(await count(`select 1 from public.chat_reads where thread = 'c:${P1}' and user_id = '${COACH}'`), 1);
  });

  await db.exec(`delete from auth.users where id in ('${P1}', '${P2}', '${P3}')`);
  assert.equal(await count('select 1 from public.chat_reads'), 0);
});

test('profile photos: only into your own folder, seen by the community, hidden from someone you blocked', async () => {
  const [Q1, Q2, OUT] = ['00000000-0000-0000-0000-00000000003a', '00000000-0000-0000-0000-00000000003b', '00000000-0000-0000-0000-00000000003c'];
  for (const [id, name] of [[Q1, 'Photo One'], [Q2, 'Photo Two'], [OUT, 'No Membership']]) await signUp(id, name, '1990-07-07');
  for (const id of [Q1, Q2]) await db.exec(`insert into public.memberships values ('${id}', current_date - 1, current_date + 365)`);
  const own = `${Q1}/abc123.jpg`;

  await as(Q1, async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', '${own}')`);
    await assert.rejects(db.query(`insert into storage.objects (bucket_id, name) values ('avatars', '${Q2}/x.jpg')`));
    await db.query(`update public.profiles set avatar_path = $1 where id = $2`, [own, Q1]);
    // The path must be in your own folder.
    await assert.rejects(db.query(`update public.profiles set avatar_path = $1 where id = $2`, [`${Q2}/x.jpg`, Q1]));
  });
  await as(Q2, async () => {
    const rows = (await db.query<{ id: string; avatar_path: string }>('select id, avatar_path from public.avatars_for($1)', [[Q1]])).rows;
    assert.deepEqual(rows.filter((r) => r.id === Q1).map((r) => r.avatar_path), [own]);
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'avatars' and name = '${own}'`), 1);
    await assert.rejects(db.query(`delete from storage.objects where bucket_id = 'avatars' and name = '${own}'`).then(async () => {
      // RLS hides the row instead of failing, so check it is still there.
      if ((await db.query(`select 1 from storage.objects where name = '${own}'`)).rows.length) throw new Error('kept');
    }));
    await db.query('select public.block_member($1)', [Q1]);
    assert.equal((await db.query('select 1 from public.avatars_for($1)', [[Q1]])).rows.length, 0);
  });
  // Without a membership, no one's photos.
  await as(OUT, async () => {
    await assert.rejects(db.query('select * from public.avatars_for($1)', [[Q1]]));
    assert.equal(await count(`select 1 from storage.objects where bucket_id = 'avatars' and name = '${own}'`), 0);
  });

  await db.exec(`delete from auth.users where id in ('${Q1}', '${Q2}', '${OUT}')`);
});

test('signed-out visitors cannot call the access helpers', async () => {
  await db.exec('set role anon;');
  try {
    await assert.rejects(db.query('select public.has_access()'));
    await assert.rejects(db.query('select public.is_coach()'));
  } finally {
    await db.exec('reset role;');
  }
});

test('reflections: answers are private to the member, the coach included; only the coach writes the prompts', async () => {
  await as(A, async () => {
    await db.query(`insert into public.reflection_entries (month, day, body) values ('2026-12', 1, 'mine')`);
    // Day 5 is a celebration, with no answer.
    await assert.rejects(db.query(`insert into public.reflection_entries (month, day, body) values ('2026-12', 5, 'x')`));
    await assert.rejects(db.query(`insert into public.reflection_entries (user_id, month, day, body) values ('${B}', '2026-12', 2, 'x')`));
    assert.equal(await count('select 1 from public.reflection_entries'), 1);
    // Members read the prompts but cannot change them.
    await assert.rejects(db.query(`insert into public.reflection_templates (day, title, intro) values (1, 'T', 'Hi')`));
    await assert.rejects(db.query(`insert into public.reflection_overrides (month, day, title, intro) values ('2026-12', 1, 'T', 'Hi')`));
  });
  await as(B, async () => {
    assert.equal(await count('select 1 from public.reflection_entries'), 0);
    await db.query(`update public.reflection_entries set body = 'changed'`);
    await db.query(`delete from public.reflection_entries`);
  });
  await as(COACH, async () => {
    assert.equal(await count('select 1 from public.reflection_entries'), 0);
    await db.query(`insert into public.reflection_templates (day, title, intro, prompt) values (2, 'Day 2', 'Hello', 'Proud of?')`);
    await db.query(`insert into public.reflection_overrides (month, day, title, intro, prompt) values ('2026-12', 2, 'December day 2', 'Hello', 'Q?')`);
    await assert.rejects(db.query(`insert into public.reflection_templates (day, title, intro) values (6, 'T', 'Hi')`));
  });
  await as(A, async () => {
    assert.equal((await db.query<{ body: string }>('select body from public.reflection_entries')).rows[0].body, 'mine');
    assert.equal(await count('select 1 from public.reflection_templates'), 1);
    assert.equal(await count(`select 1 from public.reflection_overrides where month = '2026-12'`), 1);
  });
});

test('nudges: only the coach, once a day, into the coach chat with one push that follows the member’s choice', async () => {
  const N = '00000000-0000-0000-0000-00000000003a';
  await signUp(N, 'Nudge Member', '1990-07-07');
  await db.exec(`
    insert into public.memberships values ('${N}', current_date - 1, current_date + 365);
    insert into public.push_tokens (token, user_id) values ('ExponentPushToken[nudge-test]', '${N}');
    create table public.push_log (sent jsonb);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language sql as $$ insert into public.push_log values (body) returning 0::bigint $$;
  `);
  try {
    // Members cannot nudge, read nudges or write them directly.
    await as(A, async () => {
      await assert.rejects(db.query('select public.send_nudge($1, $2)', [N, 'hi']), /Only the coach/);
      assert.equal(await count('select 1 from public.nudges'), 0);
      await assert.rejects(db.query(`insert into public.nudges (member_id, coach_id) values ('${N}', '${A}')`));
    });

    await as(COACH, async () => {
      await assert.rejects(db.query('select public.send_nudge($1, $2)', [N, '   ']), /short note/);
      await assert.rejects(db.query('select public.send_nudge($1, $2)', [COACH, 'hi']), /not found/);
      await db.query('select public.send_nudge($1, $2)', [N, ' How are your sets going today? ']);
      // A second nudge the same day is refused.
      await assert.rejects(db.query('select public.send_nudge($1, $2)', [N, 'again']), /Already nudged/);
      assert.equal(await count(`select 1 from public.nudges where member_id = '${N}'`), 1);
    });

    // The note is in the member's coach chat, and exactly one push went out: the nudge's own.
    await as(N, async () => {
      const chat = (await db.query<{ body: string }>('select body from public.direct_messages')).rows;
      assert.deepEqual(chat.map((r) => r.body), ['How are your sets going today?']);
    });
    const pushes = (await db.query<{ sent: { title: string; body: string; data: { peer: string } }[] }>('select sent from public.push_log')).rows;
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].sent[0].title, 'A nudge from your coach');
    assert.equal(pushes[0].sent[0].body, 'How are your sets going today?');
    assert.equal(pushes[0].sent[0].data.peer, 'coach');

    // A normal coach message still sends the usual push after a nudge.
    await as(COACH, () => db.query(`insert into public.direct_messages (member_id, body) values ('${N}', 'regular')`));
    assert.equal(await count('select 1 from public.push_log'), 2);

    // With message pushes turned off, the nudge still lands in chat but sends no push.
    await db.exec(`delete from public.nudges; delete from public.push_log; insert into public.notification_prefs (user_id, messages) values ('${N}', false);`);
    await as(COACH, () => db.query('select public.send_nudge($1, $2)', [N, 'quiet one']));
    assert.equal(await count('select 1 from public.push_log'), 0);
    assert.equal(await count(`select 1 from public.direct_messages where member_id = '${N}' and body = 'quiet one'`), 1);
  } finally {
    await db.exec(`
      create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
        returns bigint language sql as $$ select 0::bigint $$;
      drop table public.push_log;
      delete from auth.users where id = '${N}';
    `);
  }
});

test('announcements: scheduled ones stay hidden from members and push once when due; the coach can delete', async () => {
  const S = '00000000-0000-0000-0000-00000000004a';
  await signUp(S, 'Schedule Member', '1990-08-08');
  await db.exec(`
    insert into public.memberships values ('${S}', current_date - 1, current_date + 365);
    insert into public.push_tokens (token, user_id) values ('ExponentPushToken[schedule-test]', '${S}');
    create table public.push_log (sent jsonb);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language sql as $$ insert into public.push_log values (body) returning 0::bigint $$;
  `);
  try {
    await as(COACH, async () => {
      await db.query(`insert into public.announcements (body) values ('Now: **bold** and ==bright==')`);
      await db.query(`insert into public.announcements (body, publish_at) values ('Later', now() + interval '1 day')`);
      await assert.rejects(db.query(`insert into public.announcements (body, publish_at) values ('Too far', now() + interval '2 years')`));
      // The coach sees both.
      assert.equal(await count('select 1 from public.announcements'), 2);
    });

    // One push so far, for the one sent now, with the marks taken out.
    let pushes = (await db.query<{ sent: { body: string }[] }>('select sent from public.push_log')).rows;
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].sent[0].body, 'Now: bold and bright');

    // A member only sees the one whose time has come, and cannot schedule or delete.
    await as(S, async () => {
      assert.equal(await count('select 1 from public.announcements'), 1);
      assert.equal(await count(`select 1 from public.announcements where body = 'Later'`), 0);
      await assert.rejects(db.query(`insert into public.announcements (body) values ('x')`));
      await db.query('delete from public.announcements');
    });
    assert.equal(await count('select 1 from public.announcements'), 2);

    // Nothing is due yet, so the minute check sends nothing.
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 0);
    // Once its time comes, the member sees it and the check sends it, once.
    await db.exec(`update public.announcements set publish_at = now() - interval '1 minute' where body = 'Later'`);
    await as(S, async () => assert.equal(await count('select 1 from public.announcements'), 2));
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 1);
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 0);
    pushes = (await db.query<{ sent: { body: string }[] }>('select sent from public.push_log')).rows;
    assert.equal(pushes.length, 2);
    assert.equal(pushes[1].sent[0].body, 'Later');

    // Only the server runs the check.
    await as(S, () => assert.rejects(db.query('select public.push_due_announcements()')));

    // Editing: the coach changes the words of a sent one, and members get no second push.
    await as(COACH, async () => {
      const edited = await db.query(`update public.announcements set body = 'Later, fixed' where body = 'Later' returning id`);
      assert.equal(edited.rows.length, 1);
      // Once it has gone out, its time cannot be moved by the app (the app only moves unsent ones).
      const moved = await db.query(`update public.announcements set publish_at = now() + interval '1 hour' where body = 'Later, fixed' and pushed_at is null returning id`);
      assert.equal(moved.rows.length, 0);
    });
    assert.equal(await count('select 1 from public.push_log'), 2);
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 0);
    // A member cannot edit.
    await as(S, async () => {
      await db.query(`update public.announcements set body = 'hacked'`);
    });
    assert.equal(await count(`select 1 from public.announcements where body = 'hacked'`), 0);

    // A scheduled one moved to a new time and reworded goes out once, at the new time, with the new words.
    await as(COACH, async () => {
      await db.query(`insert into public.announcements (body, publish_at) values ('Draft', now() + interval '2 days')`);
      const moved = await db.query(`update public.announcements set body = 'Moved', publish_at = now() + interval '3 hours' where body = 'Draft' and pushed_at is null returning id`);
      assert.equal(moved.rows.length, 1);
    });
    assert.equal(await count('select 1 from public.push_log'), 2);
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 0);
    await db.exec(`update public.announcements set publish_at = now() - interval '1 minute' where body = 'Moved'`);
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 1);
    assert.equal((await db.query<{ n: number }>('select public.push_due_announcements() as n')).rows[0].n, 0);
    pushes = (await db.query<{ sent: { body: string }[] }>('select sent from public.push_log')).rows;
    assert.equal(pushes.length, 3);
    assert.equal(pushes[2].sent[0].body, 'Moved');

    // The coach deletes them all.
    await as(COACH, async () => {
      await db.query('delete from public.announcements');
      assert.equal(await count('select 1 from public.announcements'), 0);
    });
  } finally {
    await db.exec(`
      create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
        returns bigint language sql as $$ select 0::bigint $$;
      drop table public.push_log;
      delete from auth.users where id = '${S}';
    `);
  }
});

test('resources: each member records and sees only what they opened; the coach cannot see it', async () => {
  const post = (await as(COACH, () => db.query<{ id: string }>(`insert into public.posts (title) values ('Week 1') returning id`))).rows[0].id;
  try {
    await as(A, async () => {
      await db.query('insert into public.post_reads (post_id) values ($1)', [post]);
      // Again is refused, and the app ignores that.
      await assert.rejects(db.query('insert into public.post_reads (post_id) values ($1)', [post]));
      await db.query('insert into public.post_reads (user_id, post_id) values ($1, $2) on conflict do nothing', [A, post]);
      await assert.rejects(db.query('insert into public.post_reads (user_id, post_id) values ($1, $2)', [B, post]));
      assert.equal(await count('select 1 from public.post_reads'), 1);
    });
    await as(B, async () => assert.equal(await count('select 1 from public.post_reads'), 0));
    await as(COACH, async () => assert.equal(await count('select 1 from public.post_reads'), 0));
    // Deleting the resource removes the record too.
    await as(COACH, () => db.query('delete from public.posts where id = $1', [post]));
    assert.equal(await count('select 1 from public.post_reads'), 0);
  } finally {
    await db.query('delete from public.posts where id = $1', [post]);
  }
});

test('the server refuses over-long stack tasks and reflection photo paths', async () => {
  const stack = (await db.query<{ id: string }>('select id from public.stacks limit 1')).rows[0];
  if (stack) {
    await assert.rejects(
      as(COACH, () => db.query("insert into public.stack_tasks (stack_id, side, position, title, when_label, detail) values ($1, 'inner', 1, repeat('x', 121), 'Morning', '')", [stack.id])),
      /stack_tasks_title_length/,
    );
  }
  await assert.rejects(
    db.query("insert into public.reflection_photos (entry_id, user_id, path, position) values (gen_random_uuid(), $1, repeat('x', 301), 1)", [A]),
    /reflection_photos_path_length/,
  );
});
