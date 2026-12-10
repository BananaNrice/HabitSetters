// The three daily reminders. Times are saved now and used once push notifications are built.
export const REMINDERS = [
  { id: 'morning', title: 'Morning reminder', detail: 'Inner Stack', times: ['07:30', '08:00', '08:30', '06:30', '07:00'] },
  { id: 'action', title: 'Outer Stack nudge', detail: 'Before the noon deadline', times: ['11:00', '11:30', '09:00', '10:00'], outer: true },
  { id: 'evening', title: 'Evening reminder', detail: 'Inner Stack', times: ['21:00', '21:30', '22:00', '20:00', '20:30'] },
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
