import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pauseBefore, retryOnce, retryWithBackoff } from '../src/lib/retry';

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

test('retryWithBackoff waits longer each time, then stops and reports the error', async () => {
  let calls = 0;
  await assert.rejects(
    retryWithBackoff(async () => {
      calls += 1;
      throw new Error('Network request failed');
    }, { tries: 3, firstPauseMs: 0 }),
    /Network request failed/,
  );
  assert.equal(calls, 3);
});

test('retryWithBackoff stops as soon as a try works', async () => {
  let calls = 0;
  const result = await retryWithBackoff(async () => {
    calls += 1;
    if (calls < 2) throw new Error('timed out');
    return 'feed';
  }, { tries: 5, firstPauseMs: 0 });
  assert.equal(result, 'feed');
  assert.equal(calls, 2);
});

test('pauses double and are capped', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => pauseBefore(n, 1000, 5000)), [1000, 2000, 4000, 5000, 5000]);
});
