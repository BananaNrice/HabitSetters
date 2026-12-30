import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reachable } from '../src/lib/reachable';

const fast = { pauseMs: 0, timeoutMs: 50 };

test('any answer from the server counts as online, even an error page', async () => {
  const ok = await reachable('https://x.supabase.co', async () => ({ status: 401 }), fast);
  assert.equal(ok, true);
});

test('a first request lost after the app opens is tried again', async () => {
  let calls = 0;
  const ok = await reachable(
    'https://x.supabase.co',
    async () => {
      calls += 1;
      if (calls === 1) throw new Error('The network connection was lost.');
      return { status: 401 };
    },
    fast,
  );
  assert.equal(ok, true);
  assert.equal(calls, 2);
});

test('a slow first answer that times out is tried again', async () => {
  let calls = 0;
  const ok = await reachable(
    'https://x.supabase.co',
    (_url, { signal }) => {
      calls += 1;
      if (calls === 1) {
        return new Promise((_done, fail) => signal.addEventListener('abort', () => fail(new Error('aborted'))));
      }
      return Promise.resolve({ status: 401 });
    },
    fast,
  );
  assert.equal(ok, true);
  assert.equal(calls, 2);
});

test('offline only after every try fails', async () => {
  let calls = 0;
  const ok = await reachable(
    'https://x.supabase.co',
    async () => {
      calls += 1;
      throw new Error('The Internet connection appears to be offline.');
    },
    { ...fast, tries: 3 },
  );
  assert.equal(ok, false);
  assert.equal(calls, 3);
});

test('demo mode with no server is never offline', async () => {
  assert.equal(await reachable(undefined, async () => { throw new Error('no'); }, fast), true);
});
