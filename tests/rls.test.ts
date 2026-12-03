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
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
  `);
  for (const file of readdirSync('supabase/migrations').sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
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
    await assert.rejects(db.query(`insert into public.consent_events (user_id, kind, granted) values ('${B}', 'coach_journal', true)`));
  });
});

test('members cannot make themselves coach or grant themselves membership', async () => {
  await as(A, async () => {
    await assert.rejects(db.query(`update public.profiles set role = 'coach' where id = '${A}'`));
    await assert.rejects(db.query(`insert into public.memberships values ('${A}', current_date, current_date + 9999)`));
    await assert.rejects(db.query(`insert into public.announcements (body) values ('fake')`));
  });
});

test('coach reads a private journal only after the member opts in', async () => {
  const read = () => as(COACH, () => count('select 1 from public.journal_entries'));
  const consent = (granted: boolean) =>
    as(B, () => db.query(`insert into public.consent_events (user_id, kind, granted) values ('${B}', 'coach_journal', ${granted})`));
  assert.equal(await read(), 0);
  await consent(true);
  assert.equal(await read(), 1);
  await consent(false);
  assert.equal(await read(), 0);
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
