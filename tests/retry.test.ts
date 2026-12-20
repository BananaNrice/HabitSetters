import assert from 'node:assert/strict';
import { test } from 'node:test';

import { retryOnce } from '../src/lib/retry';

test('a load that fails once is tried again and succeeds', async () => {
  let calls = 0;
  const result = await retryOnce(async () => {
    calls += 1;
    if (calls === 1) throw new Error('The network connection was lost.');
    return 'chats';
  }, 0);
  assert.equal(result, 'chats');
  assert.equal(calls, 2);
});

test('a load that keeps failing still reports the error', async () => {
  let calls = 0;
  await assert.rejects(
    retryOnce(async () => {
      calls += 1;
      throw new Error('offline');
    }, 0),
    /offline/,
  );
  assert.equal(calls, 2);
});
