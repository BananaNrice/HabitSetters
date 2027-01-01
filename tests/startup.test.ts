import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sessionStorageKey, storedUser } from '../src/lib/stored-session';
import { isQuickRequest, timedFetch } from '../src/lib/timed-fetch';

test('the saved session key matches supabase-js for this project', () => {
  assert.equal(sessionStorageKey('https://qxxfkryqmnadityprtnr.supabase.co'), 'sb-qxxfkryqmnadityprtnr-auth-token');
});

test('a saved session with an expired access token still gives the member', () => {
  const raw = JSON.stringify({
    access_token: 'old',
    refresh_token: 'r1',
    expires_at: 1,
    user: { id: 'u1', user_metadata: { display_name: 'Coach cher' } },
  });
  assert.deepEqual(storedUser(raw), { id: 'u1', name: 'Coach cher' });
});

test('no saved session, a signed-out one, or junk gives nobody', () => {
  assert.equal(storedUser(null), null);
  assert.equal(storedUser(''), null);
  assert.equal(storedUser('not json'), null);
  assert.equal(storedUser(JSON.stringify({ user: { id: 'u1' } })), null);
  assert.equal(storedUser(JSON.stringify({ refresh_token: 'r1', user: null })), null);
});

test('a saved member with no name is called friend', () => {
  assert.deepEqual(storedUser(JSON.stringify({ refresh_token: 'r1', user: { id: 'u1' } })), { id: 'u1', name: 'friend' });
});

test('sign-in and data calls get a time limit, uploads do not', () => {
  assert.equal(isQuickRequest('https://x.supabase.co/auth/v1/token?grant_type=refresh_token'), true);
  assert.equal(isQuickRequest('https://x.supabase.co/rest/v1/stacks?select=*'), true);
  assert.equal(isQuickRequest('https://x.supabase.co/storage/v1/object/feed/a.mp4'), false);
  assert.equal(isQuickRequest('https://x.supabase.co/storage/v1/object/sign/feed/a.jpg'), true);
  assert.equal(isQuickRequest('https://x.supabase.co/storage/v1/object/list/avatars'), true);
});

const hang: typeof fetch = (_input, init) =>
  new Promise((_done, fail) => init?.signal?.addEventListener('abort', () => fail(new Error('Aborted'))));

test('a hung sign-in call fails after the time limit instead of waiting forever', async () => {
  const started = Date.now();
  await assert.rejects(timedFetch(hang, 30)('https://x.supabase.co/auth/v1/token'), /Aborted/);
  assert.ok(Date.now() - started < 1000);
});

test('an upload that never answers still ends, after the longer file limit', async () => {
  await assert.rejects(timedFetch(hang, 5000, 30)('https://x.supabase.co/storage/v1/object/feed/a.mp4'), /Aborted/);
});

test('an upload is not cut off by the quick time limit', async () => {
  let gotSignal: AbortSignal | undefined;
  const base: typeof fetch = async (_input, init) => {
    gotSignal = init?.signal ?? undefined;
    await new Promise((done) => setTimeout(done, 60));
    return new Response('ok');
  };
  const res = await timedFetch(base, 10)('https://x.supabase.co/storage/v1/object/feed/a.mp4');
  assert.equal(await res.text(), 'ok');
  assert.equal(gotSignal?.aborted, false);
});

test('a caller that cancels still cancels the request', async () => {
  const stop = new AbortController();
  const pending = timedFetch(hang, 5000)('https://x.supabase.co/rest/v1/stacks', { signal: stop.signal });
  stop.abort();
  await assert.rejects(pending, /Aborted/);
});

test('a quick answer comes back untouched', async () => {
  const res = await timedFetch(async () => new Response('{"ok":true}'), 1000)('https://x.supabase.co/rest/v1/stacks');
  assert.equal(await res.text(), '{"ok":true}');
});
