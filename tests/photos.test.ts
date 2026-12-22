import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fitWithin, MAX_SIDE } from '../src/lib/photo-size';

test('photos: the longest side is shrunk to 1280 pixels and the shape is kept', () => {
  assert.equal(MAX_SIDE, 1280);
  // A portrait iPhone photo is limited by its height, a landscape one by its width.
  assert.deepEqual(fitWithin(3024, 4032), { height: 1280 });
  assert.deepEqual(fitWithin(4032, 3024), { width: 1280 });
  assert.deepEqual(fitWithin(4000, 4000), { width: 1280 });
  // Small photos are left as they are.
  assert.equal(fitWithin(1080, 1280), null);
  assert.equal(fitWithin(800, undefined), null);
  // Profile photos use a smaller limit.
  assert.deepEqual(fitWithin(1200, 1200, 512), { width: 512 });
});
