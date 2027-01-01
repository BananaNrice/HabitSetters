// A copy of the stacks on this phone. Coach Cher builds a month once and rarely changes it, so the
// app shows the saved copy straight away when it opens (even with no signal), then checks the
// server and swaps in anything new. Who may read a stack is still decided by the server: the copy
// only holds what this person already loaded while they had access.
import type { MonthStack, Task } from './stack';

export type CachedStacks = {
  all: MonthStack[];
  isCoach: boolean;
  ended: boolean;
  none: boolean;
  removed: boolean;
};

const key = (userId: string) => `stacks:${userId}`;

const isText = (v: unknown): v is string => typeof v === 'string';

function isTask(v: unknown): v is Task {
  const t = v as Task;
  return !!t && isText(t.id) && (t.side === 'inner' || t.side === 'outer') && isText(t.when) && isText(t.title) && isText(t.detail);
}

function isStack(v: unknown): v is MonthStack {
  const s = v as MonthStack;
  return !!s && isText(s.month) && isText(s.topic) && isText(s.innerHeading) && isText(s.outerHeading) && Array.isArray(s.tasks) && s.tasks.every(isTask);
}

/** The saved copy, or null when there is none or it doesn't look right (then the app waits for the server). */
export function parseStackCache(raw: string | null): CachedStacks | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as CachedStacks;
    if (!v || !Array.isArray(v.all) || !v.all.every(isStack)) return null;
    if (typeof v.isCoach !== 'boolean' || typeof v.ended !== 'boolean' || typeof v.none !== 'boolean' || typeof v.removed !== 'boolean') return null;
    return { all: v.all, isCoach: v.isCoach, ended: v.ended, none: v.none, removed: v.removed };
  } catch {
    return null;
  }
}

export function readStackCache(userId: string): CachedStacks | null {
  try {
    return parseStackCache(localStorage.getItem(key(userId)));
  } catch {
    return null;
  }
}

export function writeStackCache(userId: string, stacks: CachedStacks) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(stacks));
  } catch {
    // Only a speed-up: without it the app loads from the server as before.
  }
}

export function clearStackCache(userId: string) {
  try {
    localStorage.removeItem(key(userId));
  } catch {
    // nothing saved
  }
}
