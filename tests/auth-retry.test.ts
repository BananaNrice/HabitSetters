import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isTokenRejection, retryWithFreshToken, sharedRefresh } from '../src/lib/auth-retry';

type Call = { url: string; auth: string | null; apikey: string | null };

function server(statuses: number[]) {
  const calls: Call[] = [];
  const base = (async (input: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({ url: input, auth: headers.get('Authorization'), apikey: headers.get('apikey') });
    return new Response('{}', { status: statuses[calls.length - 1] ?? 200 });
  }) as unknown as typeof fetch;
  return { base, calls };
}

const FEED = 'https://x.supabase.co/rest/v1/rpc/load_feed';
const old = { headers: { apikey: 'pk', Authorization: 'Bearer expired' }, method: 'POST', body: '{}' };

test('a load turned down for an expired token is tried once more with a fresh token', async () => {
  const { base, calls } = server([401, 200]);
  const res = await retryWithFreshToken(base, async () => 'fresh')(FEED, old);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].auth, 'Bearer fresh');
  assert.equal(calls[1].apikey, 'pk');
});

test('a load that works is not touched', async () => {
  const { base, calls } = server([200]);
  let asked = false;
  await retryWithFreshToken(base, async () => ((asked = true), 'fresh'))(FEED, old);
  assert.equal(calls.length, 1);
  assert.equal(asked, false);
});

test('with no fresh token the first answer is returned', async () => {
  const { base, calls } = server([401]);
  const res = await retryWithFreshToken(base, async () => null)(FEED, old);
  assert.equal(res.status, 401);
  assert.equal(calls.length, 1);
});

test('only one more try, even if the server still says no', async () => {
  const { base, calls } = server([401, 401]);
  const res = await retryWithFreshToken(base, async () => 'fresh')(FEED, old);
  assert.equal(res.status, 401);
  assert.equal(calls.length, 2);
});

test('sign-in calls and uploads are never tried again here', () => {
  assert.equal(isTokenRejection('https://x.supabase.co/auth/v1/token?grant_type=refresh_token', 401), false);
  assert.equal(isTokenRejection('https://x.supabase.co/storage/v1/object/feed/a.mp4', 401), false);
  assert.equal(isTokenRejection('https://x.supabase.co/storage/v1/object/sign/avatars', 401), true);
  assert.equal(isTokenRejection(FEED, 403), false);
});

test('a body that cannot be sent twice is not tried again', async () => {
  const { base, calls } = server([401, 200]);
  const res = await retryWithFreshToken(base, async () => 'fresh')(FEED, { ...old, body: new Uint8Array([1]) });
  assert.equal(res.status, 401);
  assert.equal(calls.length, 1);
});

test('many calls turned down together share one refresh', async () => {
  let runs = 0;
  const refresh = sharedRefresh(async () => {
    runs += 1;
    await new Promise((done) => setTimeout(done, 10));
    return 'fresh';
  });
  const tokens = await Promise.all([refresh(), refresh(), refresh()]);
  assert.deepEqual(tokens, ['fresh', 'fresh', 'fresh']);
  assert.equal(runs, 1);
});

test('after a failed refresh there is a short pause before the next one', async () => {
  let runs = 0;
  const refresh = sharedRefresh(async () => {
    runs += 1;
    return null;
  }, 1000);
  assert.equal(await refresh(), null);
  assert.equal(await refresh(), null);
  assert.equal(runs, 1);
});

test('a refresh that throws counts as no token', async () => {
  const refresh = sharedRefresh(async () => {
    throw new Error('The network connection was lost.');
  });
  assert.equal(await refresh(), null);
});
