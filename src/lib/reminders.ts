// The three daily reminders the member picks times for. notifications.ts schedules them on the phone.
import { dayKey } from './member-data';
import { isReflectDay, type CheckIn, type MonthStack, type Side } from './stack';

export const REMINDERS = [
  { id: 'morning', title: 'Morning reminder', detail: 'Inner Set', times: ['07:30', '08:00', '08:30', '06:30', '07:00'] },
  { id: 'action', title: 'Outer Set nudge', detail: 'Before the noon deadline', times: ['11:00', '11:30', '09:00', '10:00'], outer: true },
  { id: 'evening', title: 'Evening reminder', detail: 'Inner Set', times: ['21:00', '21:30', '22:00', '20:00', '20:30'] },
];

export const timeLabel = (time: string) => {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
};

/** Saved times, falling back to the first suggestion for any not chosen yet. */
export const reminderTimes = (saved: Record<string, string>): Record<string, string> =>
  Object.fromEntries(REMINDERS.map((r) => [r.id, saved[r.id] ?? r.times[0]]));

export const nextTime = (id: string, current: string) => {
  const times = REMINDERS.find((r) => r.id === id)?.times ?? [current];
  return times[(times.indexOf(current) + 1) % times.length];
};

const WORDS: Record<string, { title: string; body: string; side: Side }> = {
  morning: { title: 'Your Inner Set is ready', body: 'A few quiet minutes for today’s practice.', side: 'inner' },
  action: { title: 'Time for your Outer Set', body: 'Take today’s action before noon.', side: 'outer' },
  evening: { title: 'Evening check-in', body: 'There is still time for your Inner Set today.', side: 'inner' },
};

export type PlannedReminder = { key: string; at: Date; title: string; body: string };

/**
 * The reminders to schedule for the next few days. Each day uses its own month's stack, so in the
 * last days of a month the first days of the next month are already scheduled (a member who
 * doesn't open the app on the 1st still gets that day's reminders). No reminders when the member
 * turned them off (nothing saved), on reflect days, in a month with no stack, or, for today, once
 * that side of the stack is done. At most 3 a day.
 */
export function planReminders(opts: { saved: Record<string, string>; stacks: MonthStack[]; checkIns: CheckIn[]; now: Date; days?: number }): PlannedReminder[] {
  const { saved, stacks, checkIns, now, days = 7 } = opts;
  if (stacks.length === 0 || Object.keys(saved).length === 0) return [];
  const times = reminderTimes(saved);
  const today = dayKey(now);
  const sideDone = (stack: MonthStack, side: Side) => {
    const tasks = stack.tasks.filter((t) => t.side === side);
    return tasks.length > 0 && tasks.every((t) => checkIns.some((c) => c.taskId === t.id && c.day === today));
  };
  const out: PlannedReminder[] = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const stack = stacks.find((s) => s.month === dayKey(date).slice(0, 7));
    if (!stack || isReflectDay(date)) continue;
    for (const r of REMINDERS) {
      const words = WORDS[r.id];
      if (!words || !stack.tasks.some((t) => t.side === words.side)) continue;
      if (d === 0 && sideDone(stack, words.side)) continue;
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(times[r.id].slice(0, 2)), Number(times[r.id].slice(3)));
      if (at.getTime() <= now.getTime()) continue;
      out.push({ key: `${dayKey(date)}-${r.id}`, at, title: words.title, body: words.body });
    }
  }
  return out;
}
