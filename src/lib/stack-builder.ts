// What Coach Cher edits when she builds a month: the topic, the two headings and up to 3 tasks a side.
import type { MonthStack, Side } from './stack';

export const MAX_TASKS_PER_SIDE = 3;

export type DraftTask = { when: string; title: string; detail: string };

export type StackDraft = {
  /** YYYY-MM */
  month: string;
  topic: string;
  innerHeading: string;
  outerHeading: string;
  inner: DraftTask[];
  outer: DraftTask[];
};

export const emptyTask = (): DraftTask => ({ when: '', title: '', detail: '' });

export function emptyDraft(month: string): StackDraft {
  return { month, topic: '', innerHeading: '', outerHeading: '', inner: [], outer: [] };
}

export function draftFromStack(stack: MonthStack): StackDraft {
  const side = (s: Side): DraftTask[] => {
    const rows = stack.tasks.filter((t) => t.side === s).map((t) => ({ when: t.when, title: t.title, detail: t.detail }));
    return rows;
  };
  return {
    month: stack.month,
    topic: stack.topic,
    innerHeading: stack.innerHeading,
    outerHeading: stack.outerHeading,
    inner: side('inner'),
    outer: side('outer'),
  };
}

/** Trims every field and drops tasks Cher left without a title. */
export function cleanDraft(draft: StackDraft): StackDraft {
  const tasks = (rows: DraftTask[]) =>
    rows
      .map((t) => ({ when: t.when.trim(), title: t.title.trim(), detail: t.detail.trim() }))
      .filter((t) => t.title)
      .slice(0, MAX_TASKS_PER_SIDE);
  return {
    ...draft,
    topic: draft.topic.trim(),
    innerHeading: draft.innerHeading.trim(),
    outerHeading: draft.outerHeading.trim(),
    inner: tasks(draft.inner),
    outer: tasks(draft.outer),
  };
}

/** A message for Cher when the month is not ready to publish, or null when it is. */
export function checkDraft(draft: StackDraft): string | null {
  const d = cleanDraft(draft);
  if (!d.topic) return 'Add the topic for this month.';
  if (!d.innerHeading) return 'Name the Inner Stack, for example “Gratitude Within”.';
  if (!d.outerHeading) return 'Name the Outer Stack, for example “Gratitude in Action”.';
  if (d.inner.length === 0) return 'Add at least one Inner Stack task.';
  if (d.outer.length === 0) return 'Add at least one Outer Stack task.';
  if (d.inner.concat(d.outer).some((t) => !t.when)) return 'Each task needs a time of day, like Morning.';
  return null;
}

/** Moves a YYYY-MM month forward or back. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
