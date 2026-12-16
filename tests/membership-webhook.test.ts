// The RevenueCat webhook's rules, and the SQL function it calls, run against an in-process Postgres.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { membershipFromEvent, sameSecret } from '../supabase/functions/revenuecat-webhook/event';

const A = '00000000-0000-0000-0000-00000000000a';
const ms = (iso: string) => Date.parse(iso);
const base = {
  app_user_id: A,
  entitlement_ids: ['member'],
  purchased_at_ms: ms('2026-12-20T15:00:00Z'),
  expiration_at_ms: ms('2027-12-20T15:00:00Z'),
  environment: 'PRODUCTION',
};

test('a purchase saves the paid dates, ending the day after the expiry time', () => {
  assert.deepEqual(membershipFromEvent({ ...base, type: 'INITIAL_PURCHASE' }, { allowSandbox: false }), {
    kind: 'save',
    userId: A,
    startsOn: '2026-12-20',
    endsOn: '2027-12-21',
  });
  const atMidnight = membershipFromEvent({ ...base, type: 'RENEWAL', expiration_at_ms: ms('2027-12-21T00:00:00Z') }, { allowSandbox: false });
  assert.equal(atMidnight.kind === 'save' && atMidnight.endsOn, '2027-12-21');
});

test('the webhook skips what is not a paid member event', () => {
  const opts = { allowSandbox: false };
  assert.equal(membershipFromEvent({ ...base, type: 'TEST' }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent({ ...base, type: 'TRANSFER' }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', environment: 'SANDBOX' }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', environment: 'SANDBOX' }, { allowSandbox: true }).kind, 'save');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', entitlement_ids: ['other'] }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc' }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc', aliases: [A] }, opts).kind, 'save');
  assert.equal(membershipFromEvent({ ...base, type: 'RENEWAL', expiration_at_ms: null }, opts).kind, 'ignore');
  assert.equal(membershipFromEvent(undefined, opts).kind, 'ignore');
});

test('the shared secret must match exactly', () => {
  assert.equal(sameSecret('Bearer abc', 'Bearer abc'), true);
  assert.equal(sameSecret('Bearer abd', 'Bearer abc'), false);
  assert.equal(sameSecret('Bearer abc ', 'Bearer abc'), false);
  assert.equal(sameSecret(null, 'Bearer abc'), false);
  assert.equal(sameSecret('x', undefined), false);
});

const db = new PGlite();

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.profiles (id uuid primary key);
    create table public.memberships (
      user_id uuid primary key references public.profiles (id) on delete cascade,
      starts_on date not null,
      ends_on date not null check (ends_on > starts_on)
    );
    insert into public.profiles values ('${A}');
  `);
  await db.exec(readFileSync('supabase/migrations/20261216010000_store_memberships.sql', 'utf8'));
});

// Calls the function the way the webhook does, as the server's service role.
async function apply(starts: string, ends: string, member = A) {
  await db.exec('set role service_role');
  try {
    return (await db.query<{ r: string }>('select public.apply_store_membership($1, $2, $3) as r', [member, starts, ends])).rows[0].r;
  } finally {
    await db.exec('reset role');
  }
}
const row = async () => (await db.query<{ s: string; e: string }>(`select starts_on::text s, ends_on::text e from public.memberships where user_id = '${A}'`)).rows[0];

test('saving keeps the first start day and takes the newest end day', async () => {
  assert.equal(await apply('2026-12-20', '2027-12-21'), 'saved');
  assert.equal(await apply('2027-12-20', '2028-12-21'), 'saved');
  assert.deepEqual(await row(), { s: '2026-12-20', e: '2028-12-21' });
  assert.equal(await apply('2026-12-20', '2026-12-20'), 'removed');
  assert.equal(await row(), undefined);
  assert.equal(await apply('2026-12-20', '2027-12-21', '00000000-0000-0000-0000-0000000000ff'), 'no_profile');
});

test('members and anonymous callers cannot call it', async () => {
  for (const role of ['authenticated', 'anon']) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(db.query('select public.apply_store_membership($1, $2, $3)', [A, '2026-12-20', '2030-01-01']), /permission denied/);
    } finally {
      await db.exec('reset role');
    }
  }
});
