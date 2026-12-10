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

export const LAST_PRACTICE_DAY = 25;

/** Days 1 to 25 are practice days. The rest of the month is for reflecting. */
export function isReflectDay(date: Date): boolean {
  return date.getDate() > LAST_PRACTICE_DAY;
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
