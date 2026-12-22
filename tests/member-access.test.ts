// Member access: memberships Coach Cher gives to people who paid her directly (TestFlight launch),
// and the switches that turn it off for the App Store version. Runs every migration against an
// in-process Postgres, with a small stand-in for Supabase Auth that keeps each account's email.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { accessLine, addMonths, giveMessage, manualMembershipsSwitchedOn, newEndDay } from '../src/lib/member-access-rules';
import { paymentsSwitchedOn } from '../src/lib/membership-entitlement';

// Pure rules -----------------------------------------------------------------------

test('the build flag is on only when set to 1, and stays apart from payments', () => {
  assert.equal(manualMembershipsSwitchedOn('1'), true);
  assert.equal(manualMembershipsSwitchedOn(' 1 '), true);
  for (const off of [undefined, '', '0', 'true', 'yes']) assert.equal(manualMembershipsSwitchedOn(off), false);
  // TestFlight build: member access on, payments off. App Store build: the other way round.
  assert.equal(paymentsSwitchedOn({ flag: '0', iosKey: 'appl_x', platform: 'ios' }), false);
  assert.equal(paymentsSwitchedOn({ flag: '1', iosKey: 'appl_x', platform: 'ios' }), true);
});

test('end days add whole months and extend from a running membership', () => {
  assert.equal(addMonths('2026-12-22', 1), '2027-01-22');
  assert.equal(addMonths('2026-12-22', 12), '2027-12-22');
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(newEndDay('2026-12-22', 'year'), '2027-12-22');
  assert.equal(newEndDay('2026-12-22', 'month', '2027-03-01'), '2027-04-01');
  // An ended membership starts again from today.
  assert.equal(newEndDay('2026-12-22', 'month', '2026-11-01'), '2027-01-22');
});

test('Cher reads what happened in plain words', () => {
  assert.equal(giveMessage('saved', 'a@b.co', '2027-12-22').ok, true);
  assert.match(giveMessage('invited', 'a@b.co', '2027-12-22').text, /as soon as they sign up/);
  assert.equal(giveMessage('store', 'a@b.co', '2027-12-22').ok, false);
  assert.equal(giveMessage('surprise', 'a@b.co', '2027-12-22').ok, false);
  const row = { email: 'a@b.co', display_name: 'A', user_id: 'x', starts_on: '2026-12-01', ends_on: '2027-12-22', source: 'manual' as const, pending: false };
  assert.match(accessLine(row, '2026-12-22'), /^Access until Dec 22, 2027$/);
  assert.match(accessLine({ ...row, ends_on: '2026-12-22' }, '2026-12-22'), /^Ended/);
  assert.match(accessLine({ ...row, pending: true }, '2026-12-22'), /^Waiting for them to sign up/);
  assert.match(accessLine({ ...row, source: 'store' }, '2026-12-22'), /^Joined in the app/);
});

// Database -------------------------------------------------------------------------

const A = '00000000-0000-0000-0000-0000000000a1';
const B = '00000000-0000-0000-0000-0000000000b1';
const C = '00000000-0000-0000-0000-0000000000c1';
const COACH = '00000000-0000-0000-0000-0000000000cc';
const LATE = '00000000-0000-0000-0000-0000000000d1';
const db = new PGlite();

async function as<T>(user: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated;`);
  try {
    return await run();
  } finally {
    await db.exec('reset role; reset request.jwt.claim.sub;');
  }
}

const signUp = (id: string, email: string, name: string) =>
  db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
    id,
    email,
    JSON.stringify({ display_name: name, date_of_birth: '1990-01-01', accepted_terms: true }),
  ]);

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const give = (who: string, email: string, ends: string) =>
  as(who, async () => (await one<{ r: string }>('select public.coach_give_membership($1, $2::date) as r', [email, ends])).r);
const endFor = (who: string, email: string) => as(who, async () => (await one<{ r: string }>('select public.coach_end_membership($1) as r', [email])).r);
const membership = (id: string) => one<{ s: string; e: string; src: string }>('select starts_on::text s, ends_on::text e, source src from public.memberships where user_id = $1', [id]);
const inDays = async (n: number) => (await one<{ d: string }>(`select (current_date + ${n})::text d`)).d;
const hasAccess = (id: string) => as(id, async () => (await one<{ ok: boolean }>('select public.has_access() as ok')).ok);

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema storage to authenticated;
    grant select, insert, delete on storage.objects to authenticated;
    alter table storage.objects enable row level security;
    create schema extensions;
    create schema net;
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language sql as $$ select 0::bigint $$;
  `);
  for (const file of readdirSync('supabase/migrations').sort()) {
    const sql = readFileSync(`supabase/migrations/${file}`, 'utf8').replace(/^create extension if not exists pg_net[^;]*;/m, '');
    await db.exec(sql);
  }
  await signUp(A, 'paid@example.com', 'Paid Member');
  await signUp(B, 'other@example.com', 'Other Member');
  await signUp(C, 'store@example.com', 'Store Member');
  await signUp(COACH, 'coach@example.com', 'Coach');
  await db.exec(`update public.profiles set role = 'coach' where id = '${COACH}'`);
});

test('the coach gives a member access, and only a coach can', async () => {
  const ends = await inDays(365);
  assert.equal(await hasAccess(A), false);
  await assert.rejects(give(A, 'paid@example.com', ends), /Only a coach/);
  await assert.rejects(give(B, 'paid@example.com', ends), /Only a coach/);

  assert.equal(await give(COACH, '  Paid@Example.com ', ends), 'saved');
  assert.deepEqual(await membership(A), { s: (await inDays(0)), e: ends, src: 'manual' });
  assert.equal(await hasAccess(A), true);
  assert.equal(await hasAccess(B), false);
});

test('members still cannot write memberships or read invites or switches themselves', async () => {
  await as(B, async () => {
    await assert.rejects(db.query(`insert into public.memberships (user_id, starts_on, ends_on) values ('${B}', current_date, current_date + 30)`));
    await assert.rejects(db.query('select * from public.member_invites'));
    await assert.rejects(db.query('select * from public.app_switches'));
    await assert.rejects(db.query(`update public.app_switches set enabled = true`));
    await assert.rejects(db.query('select * from public.coach_member_access()'), /Only a coach/);
    await assert.rejects(db.query(`select public.coach_end_membership('paid@example.com')`), /Only a coach/);
  });
  await db.exec('set role anon');
  await assert.rejects(db.query(`select public.coach_give_membership('x@y.co', current_date + 30)`));
  await db.exec('reset role');
});

test('bad emails and dates are refused', async () => {
  await assert.rejects(give(COACH, 'not-an-email', await inDays(30)), /valid email/);
  await assert.rejects(give(COACH, 'paid@example.com', await inDays(0)), /end date/);
  await assert.rejects(give(COACH, 'paid@example.com', await inDays(800)), /end date/);
});

test('extending keeps the first start day', async () => {
  const before = await membership(A);
  const later = await inDays(400);
  assert.equal(await give(COACH, 'paid@example.com', later), 'saved');
  assert.deepEqual(await membership(A), { ...before, e: later });
});

test('someone who has not signed up yet gets access when they do', async () => {
  const ends = await inDays(30);
  assert.equal(await give(COACH, 'Late@Example.com', ends), 'invited');
  const listed = await as(COACH, async () => (await db.query<{ email: string; pending: boolean }>('select email, pending from public.coach_member_access()')).rows);
  assert.deepEqual(listed[0], { email: 'late@example.com', pending: true });

  await signUp(LATE, 'late@example.com', 'Late Member');
  assert.deepEqual(await membership(LATE), { s: await inDays(0), e: ends, src: 'manual' });
  assert.equal((await one<{ n: number }>('select count(*)::int n from public.member_invites')).n, 0);
});

test('a sign-up never fails because of the invite step', async () => {
  await signUp('00000000-0000-0000-0000-0000000000e1', null as unknown as string, 'No Email');
  assert.equal((await one<{ n: number }>(`select count(*)::int n from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'`)).n, 1);
});

test('an App Store membership and a coach are left alone', async () => {
  await db.exec('set role service_role');
  assert.equal((await one<{ r: string }>('select public.apply_store_membership($1, current_date, current_date + 365) r', [C])).r, 'saved');
  await db.exec('reset role');
  assert.equal((await membership(C)).src, 'store');
  assert.equal(await give(COACH, 'store@example.com', await inDays(30)), 'store');
  assert.equal(await endFor(COACH, 'store@example.com'), 'store');
  assert.equal(await give(COACH, 'coach@example.com', await inDays(30)), 'coach');
});

test('the webhook never shortens access Cher gave, and takes over when it runs longer', async () => {
  const cherEnds = (await membership(A)).e;
  await db.exec('set role service_role');
  const apply = async (ends: number) => (await one<{ r: string }>(`select public.apply_store_membership($1, current_date, current_date + ${ends}) r`, [A])).r;
  assert.equal(await apply(30), 'kept_manual');
  assert.equal(await apply(0), 'kept_manual'); // a refund in the app doesn't end website-paid access
  await db.exec('reset role');
  assert.deepEqual((await membership(A)).e, cherEnds);
  await db.exec('set role service_role');
  assert.equal(await apply(500), 'saved');
  await db.exec('reset role');
  assert.equal((await membership(A)).src, 'store');
});

test('ending access works and the member sees it ended', async () => {
  // B: given today, so ending removes the row (it started today).
  assert.equal(await give(COACH, 'other@example.com', await inDays(30)), 'saved');
  assert.equal(await endFor(COACH, 'other@example.com'), 'ended');
  assert.equal(await membership(B), undefined);
  // Started earlier: ends today, and has_access is false from today.
  await db.query(`update public.memberships set starts_on = current_date - 10 where user_id = '${LATE}'`);
  assert.equal(await endFor(COACH, 'late@example.com'), 'ended');
  assert.equal((await membership(LATE)).e, await inDays(0));
  assert.equal(await hasAccess(LATE), false);
  // Invites are cancelled the same way.
  await give(COACH, 'never@example.com', await inDays(30));
  assert.equal(await endFor(COACH, 'never@example.com'), 'cancelled');
  assert.equal(await endFor(COACH, 'nobody@example.com'), 'not_found');
});

test('the server switch blocks giving and ending, and given access keeps working', async () => {
  assert.equal(await give(COACH, 'other@example.com', await inDays(60)), 'saved');
  await give(COACH, 'waiting@example.com', await inDays(60));
  await db.exec(`update public.app_switches set enabled = false where name = 'manual_memberships'`);

  assert.equal(await as(COACH, async () => (await one<{ on: boolean }>('select public.manual_memberships_on() as on')).on), false);
  await assert.rejects(give(COACH, 'other@example.com', await inDays(90)), /switched off/);
  await assert.rejects(endFor(COACH, 'other@example.com'), /switched off/);
  assert.equal(await hasAccess(B), true);
  // Someone invited before the switch went off still gets in when they sign up.
  await signUp('00000000-0000-0000-0000-0000000000f1', 'waiting@example.com', 'Waiting Member');
  assert.equal((await membership('00000000-0000-0000-0000-0000000000f1')).src, 'manual');

  await db.exec(`update public.app_switches set enabled = true where name = 'manual_memberships'`);
});
