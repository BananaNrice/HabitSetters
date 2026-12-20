import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PushTokenGate, RESAVE_AFTER_MS } from '../src/lib/push-token-gate';

test('push token: the phone announcing a token we already have never starts another save', async () => {
  const gate = new PushTokenGate();
  let saves = 0;
  // A save that, like Expo, makes the phone announce its device token while it runs.
  const announce = (token: string) => {
    if (gate.isNewDevice(token)) void gate.run(save);
  };
  const save = async () => {
    saves += 1;
    announce('device-1');
    gate.rememberDevice('device-1');
    await new Promise((r) => setTimeout(r, 5));
  };
  await gate.run(save);
  // Later announcements of the same token are ignored.
  for (let i = 0; i < 50; i += 1) announce('device-1');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(saves, 1);
  // A real change saves once more.
  announce('device-2');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(saves, 2);
});

test('push token: the same token goes to the server again only after a while, or after logging out', () => {
  const gate = new PushTokenGate();
  assert.equal(gate.needsSaving('t1', 0), true);
  gate.markSaved('t1', 0);
  assert.equal(gate.needsSaving('t1', 1000), false);
  assert.equal(gate.needsSaving('t2', 1000), true);
  assert.equal(gate.needsSaving('t1', RESAVE_AFTER_MS), true);
  gate.forget();
  assert.equal(gate.needsSaving('t1', 1000), true);
});
