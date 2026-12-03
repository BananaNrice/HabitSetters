import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleStack } from '../src/lib/sample-stack';
import { countStackedDays, isReflectDay } from '../src/lib/stack';
import { checkDob, checkPassword, dobToIso, formatDob } from '../src/lib/validation';

const now = new Date(2026, 11, 3);

test('date of birth enforces 18+', () => {
  assert.equal(checkDob('12 / 03 / 2008', now), '');
  assert.match(checkDob('12 / 04 / 2008', now), /18 and over/);
  assert.match(checkDob('02 / 30 / 1990', now), /exist/);
  assert.equal(dobToIso(formatDob('01021990')), '1990-01-02');
});

test('password rules', () => {
  assert.notEqual(checkPassword('abcdefgh'), '');
  assert.equal(checkPassword('abcdefg1'), '');
});

test('total days stacked survives a missed day', () => {
  const full = (day: string) => sampleStack.map((t) => ({ taskId: t.id, day }));
  const checkIns = [...full('2026-12-01'), { taskId: 'morning', day: '2026-12-02' }, ...full('2026-12-03')];
  assert.equal(countStackedDays(sampleStack, checkIns), 2);
});

test('reflect days start on the 26th', () => {
  assert.equal(isReflectDay(new Date(2026, 11, 25)), false);
  assert.equal(isReflectDay(new Date(2026, 11, 26)), true);
});
