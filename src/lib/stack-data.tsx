// The stacks Coach Cher built, for the screens. Demo mode shows a sample month instead.
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { loadIsCoach, loadMembershipState, loadStacks } from './remote';
import { retryWithBackoff } from './retry';
import { sampleMonth } from './sample-stack';
import type { MonthStack, Task } from './stack';
import { readStackCache, writeStackCache } from './stack-cache';
import { supabase } from './supabase';
import { useToday } from './use-today';

type Stacks = {
  /** Every month the member can read, oldest first. */
  all: MonthStack[];
  /** This month's stack, or null when there isn't one the member can see yet. */
  current: MonthStack | null;
  loading: boolean;
  /** True for Coach Cher's account. */
  isCoach: boolean;
  /** True when a membership existed and has run out. Never true for the coach. */
  membershipEnded: boolean;
  /** True when the member has never had a membership (and is not a coach). */
  noMembership: boolean;
  /** True when the coach removed this member from the community. */
  removed: boolean;
  /** Loads the stacks again, after Cher saves a month. */
  reload: () => Promise<void>;
  findTask: (taskId: string) => Task | undefined;
};

const StacksContext = createContext<Stacks | null>(null);

const remote = (userId: string | null): userId is string => Boolean(supabase && userId && userId !== 'demo');

export function StackProvider({ userId, reloadKey, children }: PropsWithChildren<{ userId: string | null; reloadKey?: string }>) {
  const today = useToday();
  const [loaded, setLoaded] = useState<{ userId: string; all: MonthStack[]; isCoach: boolean; ended: boolean; none: boolean; removed: boolean } | null>(null);

  async function fetchAll(id: string) {
    if (!supabase) return { all: [], isCoach: false, ended: false, none: false, removed: false };
    const todayKey = new Date().toLocaleDateString('en-CA');
    const client = supabase;
    const [all, isCoach, state] = await Promise.all([
      // The stacks are what the Today screen needs, so a dropped request is tried again.
      retryWithBackoff(() => loadStacks(client)),
      loadIsCoach(client, id).catch(() => false),
      loadMembershipState(client, id, todayKey).catch(() => 'active' as const),
    ]);
    return { all, isCoach, ended: state === 'ended' && !isCoach, none: state === 'none' && !isCoach, removed: state === 'removed' && !isCoach };
  }

  // The copy saved on this phone last time, shown until the server answers.
  const cached = useMemo(() => (remote(userId) ? readStackCache(userId) : null), [userId]);

  useEffect(() => {
    if (!supabase || !remote(userId)) return;
    let cancelled = false;
    fetchAll(userId)
      .then((result) => {
        if (cancelled) return;
        writeStackCache(userId, result);
        setLoaded({ userId, ...result });
      })
      .catch((error: unknown) => {
        console.warn('Could not load stacks', error);
        // No signal: keep showing the saved copy if there is one.
        const fallback = readStackCache(userId) ?? { all: [], isCoach: false, ended: false, none: false, removed: false };
        if (!cancelled) setLoaded({ userId, ...fallback });
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const reload = useCallback(async () => {
    if (!remote(userId)) return;
    try {
      const result = await fetchAll(userId);
      writeStackCache(userId, result);
      setLoaded({ userId, ...result });
    } catch (error) {
      console.warn('Could not refresh stacks', error);
    }
  }, [userId]);

  const demo = !supabase;
  // What the server said this session, or else the saved copy.
  const known = loaded?.userId === userId ? loaded : cached;
  const ready = demo || !remote(userId) || !!known;
  const all = demo ? [sampleMonth] : (known?.all ?? []);
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const current = demo ? sampleMonth : (all.find((s) => s.month === month) ?? null);

  const value: Stacks = {
    all,
    current,
    loading: !ready,
    isCoach: !demo && known ? known.isCoach : false,
    membershipEnded: !demo && known ? known.ended : false,
    noMembership: !demo && known ? known.none : false,
    removed: !demo && known ? known.removed : false,
    reload,
    findTask: (taskId) => all.flatMap((s) => s.tasks).find((t) => t.id === taskId),
  };
  return <StacksContext value={value}>{children}</StacksContext>;
}

export function useStacks() {
  const stacks = use(StacksContext);
  if (!stacks) throw new Error('useStacks must be used inside StackProvider');
  return stacks;
}
