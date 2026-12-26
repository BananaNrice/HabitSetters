// Coach Cher's Dec 21 requests: bold and highlight, scheduling, and "New" resources.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hasMarks, parseRichText, plainText, toggleMark } from '../src/lib/rich-text';
import { atTime, dayLabel, dayOptions, defaultSchedule, planFor, scheduleProblem, stepHour, whenLabel } from '../src/lib/schedule';
import { updateAnnouncement } from '../src/lib/announcement-edit';
import type { SupabaseClient } from '@supabase/supabase-js';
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

test('editing a scheduled announcement opens the picker on its own day and time', () => {
  const plan = planFor(new Date(2026, 11, 27, 18, 30, 0));
  assert.equal(plan.day.getTime(), new Date(2026, 11, 27).getTime());
  assert.equal(plan.hour, 18);
  assert.equal(plan.minute, 30);
  assert.equal(atTime(plan.day, plan.hour, plan.minute).getTime(), new Date(2026, 11, 27, 18, 30).getTime());
  assert.equal(planFor(new Date(2026, 11, 27, 9, 7)).minute, 0);
});

// A stand-in for the Supabase client that records each update and answers with the rows given.
function fakeClient(answers: { id: string }[][]) {
  const calls: { values: Record<string, unknown>; filters: string[] }[] = [];
  const client = {
    from: () => ({
      update: (values: Record<string, unknown>) => {
        const call = { values, filters: [] as string[] };
        calls.push(call);
        const chain = {
          eq: (col: string, val: string) => (call.filters.push(`${col}=${val}`), chain),
          is: (col: string, val: null) => (call.filters.push(`${col} is ${val}`), chain),
          select: async () => ({ data: answers.shift() ?? [], error: null }),
        };
        return chain;
      },
    }),
  } as unknown as SupabaseClient;
  return { client, calls };
}

test('editing an announcement: words only for a sent one, and a new time only while it has not gone out', async () => {
  // A sent one: only the words change.
  let fake = fakeClient([[{ id: 'a' }]]);
  assert.deepEqual(await updateAnnouncement(fake.client, 'a', 'New words'), { timeKept: false });
  assert.deepEqual(fake.calls, [{ values: { body: 'New words' }, filters: ['id=a'] }]);

  // A scheduled one moved to a new time, only if it has not been pushed.
  const at = new Date('2026-12-28T14:00:00Z');
  fake = fakeClient([[{ id: 'b' }]]);
  assert.deepEqual(await updateAnnouncement(fake.client, 'b', 'Later words', at), { timeKept: false });
  assert.deepEqual(fake.calls, [{ values: { body: 'Later words', publish_at: at.toISOString() }, filters: ['id=b', 'pushed_at is null'] }]);

  // It went out while the coach was editing: the words are saved and the time is left alone.
  fake = fakeClient([[], [{ id: 'c' }]]);
  assert.deepEqual(await updateAnnouncement(fake.client, 'c', 'Fixed typo', 'now'), { timeKept: true });
  assert.equal(fake.calls.length, 2);
  assert.deepEqual(fake.calls[1], { values: { body: 'Fixed typo' }, filters: ['id=c'] });

  // Nothing saved at all (deleted, or not a coach) is an error the screen shows.
  fake = fakeClient([[]]);
  await assert.rejects(updateAnnouncement(fake.client, 'd', 'Gone'));
});
