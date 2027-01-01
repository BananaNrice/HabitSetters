import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseStackCache } from '../src/lib/stack-cache';

const saved = {
  all: [{ month: '2027-01', topic: 'Gratitude', innerHeading: 'Within', outerHeading: 'In Action', tasks: [{ id: 't1', side: 'inner', when: 'Morning', title: 'Write 3 things', detail: '' }] }],
  isCoach: false,
  ended: false,
  none: false,
  removed: false,
};

test('a saved copy of the stacks reads back as it was saved', () => {
  assert.deepEqual(parseStackCache(JSON.stringify(saved)), saved);
});

test('no copy, or a broken one, means waiting for the server', () => {
  assert.equal(parseStackCache(null), null);
  assert.equal(parseStackCache('not json'), null);
  assert.equal(parseStackCache(JSON.stringify({ ...saved, all: [{ month: '2027-01' }] })), null);
  assert.equal(parseStackCache(JSON.stringify({ ...saved, removed: 'no' })), null);
});
