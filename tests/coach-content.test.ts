// Coach Cher's Dec 21 requests: bold and highlight, scheduling, and "New" resources.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hasMarks, parseRichText, plainText, toggleMark } from '../src/lib/rich-text';
import { atTime, dayLabel, dayOptions, defaultSchedule, scheduleProblem, stepHour, whenLabel } from '../src/lib/schedule';
import { unreadPostIds } from '../src/lib/post-reads';

test('rich text: bold and highlight runs, and lone marks stay as typed', () => {
  assert.deepEqual(parseRichText('Do **this** first'), [
    { text: 'Do ', bold: false, highlight: false },
    { text: 'this', bold: true, highlight: false },
    { text: ' first', bold: false, highlight: false },
  ]);
  assert.deepEqual(parseRichText('==Read== it'), [
    { text: 'Read', bold: false, highlight: true },
    { text: ' it', bold: false, highlight: false },
  ]);
  assert.deepEqual(parseRichText('**==both==**'), [{ text: 'both', bold: true, highlight: true }]);
  assert.equal(plainText('2 ** 3 and a == b'), '2 ** 3 and a == b');
  assert.equal(plainText('**one** and **two** and **three'), 'one and two and **three');
  assert.equal(plainText('Plain words.'), 'Plain words.');
  assert.equal(hasMarks('**x**'), true);
  assert.equal(hasMarks('x ** y'), false);
});

test('rich text: the Bold and Highlight buttons wrap, unwrap and keep spaces outside', () => {
  const text = 'Drink water today';
  const bold = toggleMark(text, { start: 6, end: 11 }, 'bold');
  assert.equal(bold.text, 'Drink **water** today');
  assert.deepEqual(bold.selection, { start: 8, end: 13 });
  // Pressing again with the same words selected takes the mark off.
  const back = toggleMark(bold.text, bold.selection, 'bold');
  assert.equal(back.text, text);
  // Selecting the marks too also takes them off.
  assert.equal(toggleMark(bold.text, { start: 6, end: 15 }, 'bold').text, text);
  // A selection with a trailing space marks only the word.
  assert.equal(toggleMark(text, { start: 6, end: 12 }, 'highlight').text, 'Drink ==water== today');
  // Nothing selected: an empty pair with the cursor in the middle.
  const empty = toggleMark('Hi ', { start: 3, end: 3 }, 'bold');
  assert.equal(empty.text, 'Hi ****');
  assert.deepEqual(empty.selection, { start: 5, end: 5 });
});

test('schedule: days, labels and times in the future only', () => {
  const now = new Date(2026, 11, 21, 15, 10);
  const days = dayOptions(now);
  assert.equal(days.length, 14);
  assert.equal(dayLabel(days[0], now), 'Today');
  assert.equal(dayLabel(days[1], now), 'Tomorrow');
  assert.equal(dayLabel(days[2], now), 'Wed, Dec 23');
  // The days run over the new year.
  assert.equal(days[13].getFullYear(), 2027);
  const plan = defaultSchedule(now);
  assert.equal(whenLabel(atTime(plan.day, plan.hour, plan.minute), now), 'tomorrow at 9:00 AM');
  assert.equal(whenLabel(atTime(days[2], 18, 30), now), 'Wed, Dec 23 at 6:30 PM');
  assert.equal(scheduleProblem(atTime(days[0], 15, 0), now), 'Pick a time later than now.');
  assert.equal(scheduleProblem(atTime(days[0], 15, 30), now), '');
  assert.equal(stepHour(23, 1), 0);
  assert.equal(stepHour(0, -1), 23);
});

test('resources: the ones not opened yet are new', () => {
  assert.deepEqual(unreadPostIds(['a', 'b', 'c'], new Set(['b'])), ['a', 'c']);
  assert.deepEqual(unreadPostIds([], new Set(['b'])), []);
});
