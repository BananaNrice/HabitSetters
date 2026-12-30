import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayKey, dayState, emptyMemberData, isDone, parseMemberData, saveEntry, setDone, shownName, initials } from '../src/lib/member-data';
import { firstUrl, meta } from '../src/lib/link-preview';
import { sampleStack } from '../src/lib/sample-stack';
import { nextTime, planReminders, reminderTimes } from '../src/lib/reminders';
import { countStackedDays, isReflectDay, lastPracticeDay, reflectionDay } from '../src/lib/stack';
import { checkPrompt, DEFAULT_PROMPTS, fillPrompt, fillText, nextMonthKey, reflectionDate, resolvePrompt, setName } from '../src/lib/reflection-prompts';
import { nudgeProblem, nudgeText } from '../src/lib/nudges';
import { checkDob, checkPassword, dobToIso, formatDob } from '../src/lib/validation';
import { hasMemberEntitlement, memberPackages, paymentsSwitchedOn, periodWords, pickMemberPackage, planName, purchaseFailure } from '../src/lib/membership-entitlement';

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

test('the last 5 days of every month are reflection days, February included', () => {
  // December has 31 days: practice 1 to 26, reflect 27 to 31.
  assert.equal(lastPracticeDay(new Date(2026, 11, 3)), 26);
  assert.equal(isReflectDay(new Date(2026, 11, 26)), false);
  assert.equal(isReflectDay(new Date(2026, 11, 27)), true);
  assert.equal(reflectionDay(new Date(2026, 11, 27)), 1);
  assert.equal(reflectionDay(new Date(2026, 11, 31)), 5);
  assert.equal(reflectionDay(new Date(2026, 11, 26)), null);
  // November has 30: reflect 26 to 30.
  assert.equal(reflectionDay(new Date(2026, 10, 26)), 1);
  // February 2027 has 28: practice 1 to 23, reflect 24 to 28. Leap years have 29.
  assert.equal(lastPracticeDay(new Date(2027, 1, 10)), 23);
  assert.equal(reflectionDay(new Date(2027, 1, 24)), 1);
  assert.equal(reflectionDay(new Date(2028, 1, 29)), 5);
  assert.equal(reflectionDate('2027-02', 1), '2027-02-24');
  assert.equal(reflectionDate('2026-12', 5), '2026-12-31');
  assert.equal(nextMonthKey('2026-12'), '2027-01');
});

const december = {
  month: '2026-12',
  topic: 'Gratitude',
  innerHeading: 'Gratitude Within',
  outerHeading: 'Gratitude in Action',
  tasks: [
    { id: 'a', side: 'inner' as const, when: 'Morning', title: 'Morning gratitude', detail: '' },
    { id: 'b', side: 'outer' as const, when: 'By 12 p.m.', title: 'Gratitude in action', detail: '' },
  ],
};

test('reflection prompts fill in the month and fall back to task titles', () => {
  assert.equal(fillText('Our Outer Set: {outer_set}. For {days} days, {topic}.', december, 26), 'Our Outer Set: Gratitude in Action. For 26 days, Gratitude.');
  assert.equal(setName({ ...december, innerHeading: '' }, 'inner'), 'Morning gratitude');
  assert.equal(fillText('Began this month’s {topic} sets.', null, 23), 'Began this month’s sets.');
  assert.equal(fillText('Keep {unknown}', december, 26), 'Keep {unknown}');
  const day3 = fillPrompt(DEFAULT_PROMPTS[3], december, 26);
  assert.match(day3.intro, /Gratitude in Action/);
  assert.doesNotMatch(Object.values(DEFAULT_PROMPTS).map((p) => `${p.title}${p.intro}${p.prompt}${p.outro}`).join(''), /Thanksgiving|December|November|25 days/);
});

test('a month’s own wording wins over the template, the template over the default; Day 5 has no journal prompt', () => {
  const row = (day: number, title: string) => ({ day, title, intro: 'Hi', prompt: 'Q?', outro: '' });
  assert.equal(resolvePrompt(2, [], []).source, 'default');
  assert.equal(resolvePrompt(2, [row(2, 'T')], []).prompt.title, 'T');
  const month = resolvePrompt(2, [row(2, 'T')], [row(2, 'M')]);
  assert.equal(month.source, 'month');
  assert.equal(month.prompt.title, 'M');
  assert.equal(resolvePrompt(5, [row(5, 'Party')], []).prompt.prompt, '');
  assert.equal(DEFAULT_PROMPTS[5].prompt, '');
  assert.equal(checkPrompt({ title: 'T', intro: 'Hi', prompt: '', outro: '' }, 2), 'Add the journal question for this day.');
  assert.equal(checkPrompt({ title: 'T', intro: 'Hi', prompt: '', outro: '' }, 5), '');
  for (const [day, p] of Object.entries(DEFAULT_PROMPTS)) assert.equal(checkPrompt(p, Number(day)), '');
});

test('days use the local calendar, even late at night', () => {
  assert.equal(dayKey(new Date(2026, 11, 5, 23, 30)), '2026-12-05');
});

test('check-ins can be added once and removed', () => {
  let data = setDone(emptyMemberData, 'morning', '2026-12-05', true);
  data = setDone(data, 'morning', '2026-12-05', true);
  assert.equal(data.checkIns.length, 1);
  assert.equal(dayState(data, sampleStack, '2026-12-05'), 'partial');
  assert.equal(setDone(data, 'morning', '2026-12-05', false).checkIns.length, 0);
});

test('a journal entry checks the task off and stays private', () => {
  assert.equal('coachCanReadJournal' in emptyMemberData, false);
  const data = saveEntry(emptyMemberData, { taskId: 'morning', day: '2026-12-05', text: 'coffee', shared: false, photos: [] });
  assert.equal(isDone(data, 'morning', '2026-12-05'), true);
  assert.equal(saveEntry(data, { taskId: 'morning', day: '2026-12-05', text: ' ', shared: false, photos: [] }).journal.length, 0);
});

test('a reflection can be photos only, and old saved entries get an empty photo list', () => {
  const photoOnly = saveEntry(emptyMemberData, { taskId: 'morning', day: '2026-12-05', text: '', shared: false, photos: ['u/a.jpg'] });
  assert.equal(photoOnly.journal.length, 1);
  assert.equal(isDone(photoOnly, 'morning', '2026-12-05'), true);
  const old = JSON.stringify({ ...emptyMemberData, journal: [{ taskId: 'morning', day: '2026-12-05', text: 'hi', shared: false }] });
  assert.deepEqual(parseMemberData(old).journal[0].photos, []);
});

test('saved data survives a round trip and bad data is ignored', () => {
  const data = setDone(emptyMemberData, 'action', '2026-12-05', true);
  assert.deepEqual(parseMemberData(JSON.stringify(data)), data);
  assert.deepEqual(parseMemberData('{broken'), emptyMemberData);
});

test('a chosen display name replaces the sign-up name', () => {
  assert.equal(shownName(emptyMemberData, 'Jamie'), 'Jamie');
  assert.equal(shownName({ ...emptyMemberData, displayName: ' Jam ' }, 'Jamie'), 'Jam');
  assert.equal(initials('  jamie  santos lee '), 'JS');
  assert.equal(initials(''), '');
});

test('reminder times fill gaps and cycle', () => {
  assert.equal(reminderTimes({ morning: '06:30' }).morning, '06:30');
  assert.equal(reminderTimes({}).evening, '21:00');
  assert.equal(nextTime('action', '10:00'), '11:00');
});

// Saving to Supabase -------------------------------------------------------------------------

import { diffMemberData, memberDataFromRemote, stackFromRow } from '../src/lib/sync';
import { totalStackedDays } from '../src/lib/stack';

test('only what changed is sent to the database', () => {
  const start = { ...emptyMemberData, why: 'a', checkIns: [{ taskId: 't-1', day: '2026-12-09' }] };
  assert.deepEqual(diffMemberData(start, start), []);

  const next = saveEntry(
    setDone({ ...start, onboarded: true, why: 'b', reminders: { morning: '08:00' } }, 't-1', '2026-12-09', false),
    { taskId: 't-2', day: '2026-12-09', text: 'one\ntwo', shared: false, photos: [] },
  );
  const ops = diffMemberData(start, next);
  assert.deepEqual(ops.find((o) => o.kind === 'profile'), { kind: 'profile', fields: { onboarded: true, why: 'b' } });
  assert.ok(ops.some((o) => o.kind === 'reminder' && o.slot === 'morning' && o.time === '08:00'));
  assert.ok(ops.some((o) => o.kind === 'check' && o.taskId === 't-1' && !o.done));
  assert.ok(ops.some((o) => o.kind === 'check' && o.taskId === 't-2' && o.done));
  assert.ok(ops.some((o) => o.kind === 'journal' && o.taskId === 't-2' && o.text === 'one\ntwo'));

  const cleared = saveEntry(next, { taskId: 't-2', day: '2026-12-09', text: '  ', shared: false, photos: [] });
  assert.ok(diffMemberData(next, cleared).some((o) => o.kind === 'journalDelete'));

  // Photos: added, reordered and removed ones are sent as one list, with the files to delete.
  const withPhotos = saveEntry(start, { taskId: 't-2', day: '2026-12-09', text: '', shared: true, photos: ['u/a.jpg', 'u/b.jpg'] });
  const added = diffMemberData(start, withPhotos);
  assert.ok(added.some((o) => o.kind === 'journal' && o.shared));
  assert.deepEqual(added.find((o) => o.kind === 'photos'), { kind: 'photos', taskId: 't-2', day: '2026-12-09', paths: ['u/a.jpg', 'u/b.jpg'], removed: [] });
  const trimmed = saveEntry(withPhotos, { taskId: 't-2', day: '2026-12-09', text: '', shared: true, photos: ['u/b.jpg'] });
  assert.deepEqual(diffMemberData(withPhotos, trimmed), [{ kind: 'photos', taskId: 't-2', day: '2026-12-09', paths: ['u/b.jpg'], removed: ['u/a.jpg'] }]);
  const deleted = saveEntry(trimmed, { taskId: 't-2', day: '2026-12-09', text: '', shared: true, photos: [] });
  assert.deepEqual(diffMemberData(trimmed, deleted), [{ kind: 'journalDelete', taskId: 't-2', day: '2026-12-09', files: ['u/b.jpg'] }]);
  assert.deepEqual(diffMemberData(start, { ...start, birthdayGreeting: true, emailNews: true }), [
    { kind: 'consent', consent: 'birthday', granted: true },
    { kind: 'consent', consent: 'marketing', granted: true },
  ]);
});

test('saved rows turn back into the data the screens use', () => {
  const data = memberDataFromRemote({
    profile: { display_name: 'Jamie', why: null, support_style: 'gentle_nudges', onboarded: true },
    reminders: [{ slot: 'morning', remind_at: '07:00:00' }, { slot: 'evening', remind_at: '21:30:00' }],
    checkIns: [{ task_id: 't-3', day: '2026-12-09' }],
    journal: [
      { task_id: 't-2', day: '2026-12-09', body: 'x', shared_with_community: true, reflection_photos: [{ path: 'u/b.jpg', position: 2 }, { path: 'u/a.jpg', position: 1 }] },
      { task_id: null, day: '2026-12-09', body: 'orphan', shared_with_community: false, reflection_photos: [] },
    ],
  });
  assert.equal(data.displayName, 'Jamie');
  assert.equal(data.why, '');
  assert.deepEqual(data.reminders, { morning: '07:00', evening: '21:30' });
  assert.deepEqual(data.checkIns, [{ taskId: 't-3', day: '2026-12-09' }]);
  assert.deepEqual(data.journal, [{ taskId: 't-2', day: '2026-12-09', text: 'x', shared: true, photos: ['u/a.jpg', 'u/b.jpg'] }]);
});

test('a month’s stack from the database keeps Cher’s topic, headings and task order', () => {
  const stack = stackFromRow({
    month: '2026-12-01',
    topic: ' Kindness ',
    inner_heading: 'Kindness Within',
    outer_heading: null,
    stack_tasks: [
      { id: 'o1', side: 'outer', position: 1, when_label: 'By noon', title: 'Do one kind thing', detail: 'Tell someone' },
      { id: 'i2', side: 'inner', position: 2, when_label: 'Evening', title: 'Evening', detail: 'b' },
      { id: 'i1', side: 'inner', position: 1, when_label: 'Morning', title: 'Morning', detail: 'a' },
    ],
  });
  assert.equal(stack.month, '2026-12');
  assert.equal(stack.topic, 'Kindness');
  assert.equal(stack.innerHeading, 'Kindness Within');
  assert.equal(stack.outerHeading, '');
  assert.deepEqual(stack.tasks.map((t) => t.id), ['i1', 'i2', 'o1']);
  assert.equal(stack.tasks[2].when, 'By noon');
});

test('total days stacked adds up across months with different tasks', () => {
  const dec = { month: '2026-12', topic: 'A', innerHeading: '', outerHeading: '', tasks: [
    { id: 'd1', side: 'inner' as const, when: '', title: '', detail: '' },
    { id: 'd2', side: 'outer' as const, when: '', title: '', detail: '' },
  ] };
  const jan = { month: '2027-01', topic: 'B', innerHeading: '', outerHeading: '', tasks: [
    { id: 'j1', side: 'inner' as const, when: '', title: '', detail: '' },
  ] };
  const checks = [
    { taskId: 'd1', day: '2026-12-01' }, { taskId: 'd2', day: '2026-12-01' }, // full day
    { taskId: 'd1', day: '2026-12-02' }, // half a day
    { taskId: 'j1', day: '2027-01-05' }, // full day (one task)
  ];
  assert.equal(totalStackedDays([dec, jan], checks), 2);
  assert.equal(totalStackedDays([], checks), 0);
});

import { checkDraft, cleanDraft, draftFromStack, emptyDraft, shiftMonth, monthLabel } from '../src/lib/stack-builder';

test('stack builder: months, drafts and checks', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(monthLabel('2027-02'), 'February 2027');
  const d = emptyDraft('2027-01');
  assert.match(checkDraft(d)!, /topic/);
  const full = {
    ...d,
    topic: ' Gratitude ',
    innerHeading: 'Within',
    outerHeading: 'In Action',
    inner: [{ when: 'Morning', title: ' Write ', detail: '' }, { when: '', title: '   ', detail: '' }],
    outer: [{ when: 'Day', title: 'Kind act', detail: '' }],
  };
  assert.equal(checkDraft(full), null);
  assert.equal(cleanDraft(full).inner.length, 1);
  assert.equal(cleanDraft(full).topic, 'Gratitude');
  assert.match(checkDraft({ ...full, outer: [{ when: '', title: 'x', detail: '' }] })!, /time of day/);
  const back = draftFromStack({ month: '2027-01', topic: 'T', innerHeading: 'A', outerHeading: 'B', tasks: [{ id: '1', side: 'outer', when: 'Day', title: 'x', detail: '' }] });
  assert.equal(back.outer.length, 1);
  assert.equal(back.inner.length, 0);
});

import { memberRows, memberStats } from '../src/lib/sync';

test('members list: admin, active, ended and no access', () => {
  const rows = memberRows(
    [
      { id: 'a', display_name: 'Cher', role: 'coach' },
      { id: 'b', display_name: 'Ana', role: 'member' },
      { id: 'c', display_name: 'Bo', role: 'member' },
      { id: 'd', display_name: 'Cy', role: 'member' },
    ],
    [
      { user_id: 'b', starts_on: '2026-12-01', ends_on: '2027-12-01' },
      { user_id: 'c', starts_on: '2025-01-01', ends_on: '2025-12-31' },
    ],
    '2026-12-09',
  );
  assert.deepEqual(rows.map((r) => r.status), ['Admin', 'Active until 2027-12-01', 'Ended', 'No access yet']);
  assert.equal(rows[0].admin, true);
});

test('member stats for the admin are totals, never streaks', () => {
  const stack = {
    month: '2026-12',
    topic: 'Gratitude',
    innerHeading: '',
    outerHeading: '',
    tasks: [
      { id: 'i1', side: 'inner' as const, when: 'Morning', title: 'a', detail: '' },
      { id: 'o1', side: 'outer' as const, when: 'Noon', title: 'b', detail: '' },
    ],
  };
  const checks = [
    { taskId: 'i1', day: '2026-12-01' },
    { taskId: 'o1', day: '2026-12-01' },
    { taskId: 'i1', day: '2026-12-02' },
    { taskId: 'i1', day: '2026-12-04' },
    { taskId: 'o1', day: '2026-12-04' },
  ];
  assert.deepEqual(memberStats([stack], checks, '2026-12'), { total: 2, month: 2, inner: 3, outer: 2 });
  assert.deepEqual(memberStats([], checks, '2026-12'), { total: 0, month: 0, inner: 0, outer: 0 });
});

test('reminders: skipped once done, off when nothing saved, none on reflect days', () => {
  const stack = { month: '2026-12', topic: '', innerHeading: '', outerHeading: '', tasks: sampleStack };
  const saved = { morning: '07:30', action: '11:00', evening: '21:00' };
  const morning = new Date(2026, 11, 3, 6, 0);
  assert.equal(planReminders({ saved: {}, stacks: [stack], checkIns: [], now: morning }).length, 0);
  assert.equal(planReminders({ saved, stacks: [stack], checkIns: [], now: morning, days: 1 }).length, 3);
  const inner = sampleStack.filter((t) => t.side === 'inner').map((t) => ({ taskId: t.id, day: '2026-12-03' }));
  assert.equal(planReminders({ saved, stacks: [stack], checkIns: inner, now: morning, days: 1 }).length, 1);
  assert.equal(planReminders({ saved, stacks: [stack], checkIns: [], now: new Date(2026, 11, 27, 6, 0), days: 3 }).length, 0);
  assert.equal(planReminders({ saved, stacks: [stack], checkIns: [], now: new Date(2026, 11, 3, 12, 0), days: 1 }).length, 1);
  // In the last reflection days, the next month's first days are already scheduled from its own stack.
  const january = { ...stack, month: '2027-01' };
  const lateDec = new Date(2026, 11, 30, 12, 0);
  const plan = planReminders({ saved, stacks: [stack, january], checkIns: [], now: lateDec, days: 7 });
  assert.equal(plan.length, 15);
  assert.equal(plan[0].key, '2027-01-01-morning');
  // Without next month's stack, nothing is scheduled yet.
  assert.equal(planReminders({ saved, stacks: [stack], checkIns: [], now: lateDec, days: 7 }).length, 0);
  // Today's check-ins only stop today's reminders for that side.
  const innerJan1 = inner.map((c) => ({ ...c, day: '2027-01-01' }));
  assert.equal(planReminders({ saved, stacks: [stack, january], checkIns: innerJan1, now: new Date(2027, 0, 1, 6, 0), days: 2 }).length, 4);
});

test('feed links: first https link is found, and page details are read', () => {
  assert.equal(firstUrl('look at https://example.com/a?b=1, so good'), 'https://example.com/a?b=1');
  assert.equal(firstUrl('http://insecure.com and nothing else'), null);
  const html = '<meta property="og:title" content="Gratitude &amp; growth"><meta name="og:image" content=\'https://x.com/i.jpg\'>';
  assert.equal(meta(html, 'og:title'), 'Gratitude & growth');
  assert.equal(meta(html, 'og:image'), 'https://x.com/i.jpg');
  assert.equal(meta(html, 'og:site_name'), null);
});

test('payments stay off unless the flag, the key and iOS are all set', () => {
  assert.equal(paymentsSwitchedOn({ flag: '1', iosKey: 'appl_x', platform: 'ios' }), true);
  assert.equal(paymentsSwitchedOn({ flag: '0', iosKey: 'appl_x', platform: 'ios' }), false);
  assert.equal(paymentsSwitchedOn({ flag: '1', iosKey: '', platform: 'ios' }), false);
  assert.equal(paymentsSwitchedOn({ flag: '1', iosKey: 'appl_x', platform: 'web' }), false);
  assert.equal(paymentsSwitchedOn({ platform: 'ios' }), false);
});

test('member entitlement is read from active entitlements only', () => {
  assert.equal(hasMemberEntitlement({ entitlements: { active: { member: {} } } }), true);
  assert.equal(hasMemberEntitlement({ entitlements: { active: {} } }), false);
  assert.equal(hasMemberEntitlement(null), false);
});

test('the membership sells yearly first, then monthly, then any other package, each once', () => {
  const annual = { identifier: '$rc_annual', packageType: 'ANNUAL' };
  const monthly = { identifier: '$rc_monthly', packageType: 'MONTHLY' };
  const weekly = { identifier: '$rc_weekly', packageType: 'WEEKLY' };
  assert.deepEqual(memberPackages({ annual, monthly, availablePackages: [weekly, monthly, annual] }), [annual, monthly, weekly]);
  assert.deepEqual(memberPackages({ annual: null, monthly, availablePackages: [monthly] }), [monthly]);
  assert.deepEqual(memberPackages({ annual: null, monthly: null, availablePackages: [] }), []);
  assert.deepEqual(memberPackages(null), []);
  assert.equal(pickMemberPackage({ annual, monthly, availablePackages: [monthly, annual] }), annual);
  assert.equal(pickMemberPackage({ annual: null, monthly: null, availablePackages: [] }), null);
});

test('plans are named by their period', () => {
  assert.equal(planName('P1Y', 'HabitSetters Yearly'), 'Yearly');
  assert.equal(planName('P1M', 'HabitSetters Monthly'), 'Monthly');
  assert.equal(planName('P6M', 'Half year'), 'Half year');
  assert.equal(planName(null, 'Lifetime'), 'Lifetime');
});

test('store periods read as words', () => {
  assert.equal(periodWords('P1Y'), 'year');
  assert.equal(periodWords('P1M'), 'month');
  assert.equal(periodWords('P3M'), '3 months');
  assert.equal(periodWords(null), null);
  assert.equal(periodWords('weird'), null);
});

test('a failed purchase is sorted into cancelled, pending or failed', () => {
  assert.equal(purchaseFailure({ code: '1' }), 'cancelled');
  assert.equal(purchaseFailure({ code: '2', userCancelled: true }), 'cancelled');
  assert.equal(purchaseFailure({ code: '20' }), 'pending');
  assert.equal(purchaseFailure({ code: '10' }), 'failed');
  assert.equal(purchaseFailure(new Error('boom')), 'failed');
});

test('nudge note starts friendly and refusals read plainly', () => {
  assert.equal(nudgeText('Jamie Cruz'), 'Hi Jamie, just checking in. How are your sets going today? You’ve got this.');
  assert.match(nudgeText('  '), /^Hi, just checking in/);
  assert.doesNotMatch(nudgeText('Jamie'), /stack/i);
  assert.match(nudgeProblem('Already nudged today'), /already nudged them today/);
  assert.match(nudgeProblem('Only the coach can send nudges'), /Only the coach/);
  assert.match(nudgeProblem('fetch failed'), /did not send/);
});

test('email links: a reset link signs in for a new password, an expired one says so', async () => {
  const { parseAuthLink } = await import('../src/lib/auth-link');
  assert.deepEqual(parseAuthLink('habitsetters://reset-password#access_token=a&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery'), {
    kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'recovery',
  });
  assert.equal(parseAuthLink('habitsetters://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired').kind, 'error');
  assert.equal(parseAuthLink('habitsetters://reset-password?error_description=Something+else').kind, 'error');
  assert.deepEqual(parseAuthLink('habitsetters://chat/coach'), { kind: 'none' });
  assert.deepEqual(parseAuthLink(null), { kind: 'none' });
});

test('email links: a link whose "#" arrives as %23 still signs in', async () => {
  const { parseAuthLink } = await import('../src/lib/auth-link');
  assert.deepEqual(parseAuthLink('habitsetters://reset-password%23access_token=a&refresh_token=r&type=recovery'), {
    kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'recovery',
  });
});

test('reset requests: the message says what really happened', async () => {
  const { resetRequestProblem, isNetworkError } = await import('../src/lib/auth-errors');
  // What Supabase sent Jim on Dec 21 when he asked again within a minute.
  const wait = resetRequestProblem({ name: 'AuthApiError', status: 429, code: 'over_email_send_rate_limit', message: 'For security purposes, you can only request this after 35 seconds.' });
  assert.equal(wait.wait, 35);
  assert.match(wait.message, /another link in 35 seconds/);
  assert.equal(resetRequestProblem({ status: 429, message: 'For security purposes, you can only request this after 1 second.' }).message, 'For your security, you can ask for another link in 1 second.');
  const hourly = resetRequestProblem({ status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' });
  assert.equal(hourly.wait, null);
  assert.match(hourly.message, /Too many reset emails/);
  assert.match(resetRequestProblem({ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' }).message, /Check your connection/);
  assert.match(resetRequestProblem({ status: 400, code: 'email_address_not_authorized', message: 'Email address not authorized' }).message, /support@habitsetters.com/);
  assert.match(resetRequestProblem({ status: 500, message: 'Error sending recovery email' }).message, /try again in a minute/);
  assert.equal(isNetworkError({ name: 'AuthApiError', status: 403, message: 'Session from session_id claim in JWT does not exist' }), false);
});

test('reset links: a dropped connection is tried again, a used link is not', async () => {
  const { retryOnNetwork } = await import('../src/lib/auth-errors');
  let calls = 0;
  const ok = await retryOnNetwork(async () => {
    calls += 1;
    return { error: calls < 3 ? { name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' } : null };
  }, 3, 0);
  assert.equal(ok.error, null);
  assert.equal(calls, 3);
  calls = 0;
  const used = await retryOnNetwork(async () => {
    calls += 1;
    return { error: { name: 'AuthApiError', status: 403, message: 'invalid JWT' } };
  }, 3, 0);
  assert.ok(used.error);
  assert.equal(calls, 1);
});
