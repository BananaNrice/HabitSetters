// Picking a time for a scheduled announcement: a day from the next two weeks, an hour and a
// quarter hour, all in the phone's own time zone.

export const SCHEDULE_DAYS = 14;
export const MINUTES = [0, 15, 30, 45] as const;

/** Midnight of today and each of the following days. */
export function dayOptions(now: Date, count = SCHEDULE_DAYS): Date[] {
  return Array.from({ length: count }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
}

/** The chosen day at the chosen hour (0 to 23) and minute. */
export const atTime = (day: Date, hour: number, minute: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);

/** The picker's day, hour and minute for a time already chosen, such as a scheduled announcement being edited. */
export function planFor(at: Date): { day: Date; hour: number; minute: number } {
  return { day: new Date(at.getFullYear(), at.getMonth(), at.getDate()), hour: at.getHours(), minute: Math.floor(at.getMinutes() / 15) * 15 };
}

/** Tomorrow at 9:00 AM: a sensible first suggestion. */
export function defaultSchedule(now: Date): { day: Date; hour: number; minute: number } {
  return { day: dayOptions(now, 2)[1], hour: 9, minute: 0 };
}

/** "Today", "Tomorrow", or the weekday and date, such as "Tue, Dec 23". */
export function dayLabel(day: Date, now: Date): string {
  const days = Math.round((atTime(day, 12, 0).getTime() - atTime(now, 12, 0).getTime()) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "9:00 AM". */
export const timeLabel = (hour: number, minute: number) => atTime(new Date(2000, 0, 1), hour, minute).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** "Tue, Dec 23 at 9:00 AM", or "today at 9:00 AM" (lower case, for the middle of a sentence). */
export function whenLabel(at: Date, now: Date): string {
  const day = dayLabel(at, now);
  return `${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : day} at ${timeLabel(at.getHours(), at.getMinutes())}`;
}

/** What is wrong with the chosen time, or '' when it can be used. */
export function scheduleProblem(at: Date, now: Date): string {
  if (at.getTime() <= now.getTime() + 60000) return 'Pick a time later than now.';
  return '';
}

/** An hour (0 to 23) moved by one, wrapping round the day. */
export const stepHour = (hour: number, by: 1 | -1) => (hour + by + 24) % 24;
