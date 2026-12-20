export type Side = 'inner' | 'outer';

export type Task = { id: string; side: Side; when: string; title: string; detail: string };

export type CheckIn = { taskId: string; day: string };

/** One month's stack as Coach Cher built it. */
export type MonthStack = {
  /** YYYY-MM */
  month: string;
  topic: string;
  /** Names of the two sides, for example "Gratitude Within". Empty when Cher left them blank. */
  innerHeading: string;
  outerHeading: string;
  tasks: Task[];
};

/** The last 5 days of every month are reflection days, February included. */
export const REFLECT_DAYS = 5;

export const daysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

/** The last practice day of this date's month: 26 in a 31-day month, 25 in a 30-day month, 23 in February. */
export function lastPracticeDay(date: Date): number {
  return daysInMonth(date) - REFLECT_DAYS;
}

export function isReflectDay(date: Date): boolean {
  return date.getDate() > lastPracticeDay(date);
}

/** Which reflection day this is, 1 to 5, or null on a practice day. */
export function reflectionDay(date: Date): number | null {
  const n = date.getDate() - lastPracticeDay(date);
  return n >= 1 ? n : null;
}

/**
 * Total days stacked, never a streak that resets.
 * A day counts when every task in the stack is checked off. Late check-ins count.
 */
export function countStackedDays(tasks: Task[], checkIns: CheckIn[]): number {
  if (tasks.length === 0) return 0;
  const byDay = new Map<string, Set<string>>();
  for (const { day, taskId } of checkIns) {
    if (!byDay.has(day)) byDay.set(day, new Set());
    byDay.get(day)!.add(taskId);
  }
  return [...byDay.values()].filter((done) => tasks.every((t) => done.has(t.id))).length;
}

/** Total days stacked across every month. Task ids are unique to a month, so one list of check-ins is enough. */
export function totalStackedDays(stacks: MonthStack[], checkIns: CheckIn[]): number {
  return stacks.reduce((sum, stack) => sum + countStackedDays(stack.tasks, checkIns), 0);
}
