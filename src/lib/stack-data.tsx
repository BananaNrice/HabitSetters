// The stacks Coach Cher built, for the screens. Demo mode shows a sample month instead.
import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';

import { loadIsCoach, loadMembershipState, loadStacks } from './remote';
import { sampleMonth } from './sample-stack';
import type { MonthStack, Task } from './stack';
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
    const [all, isCoach, state] = await Promise.all([
      loadStacks(supabase),
      loadIsCoach(supabase, id).catch(() => false),
      loadMembershipState(supabase, id, todayKey).catch(() => 'active' as const),
    ]);
    return { all, isCoach, ended: state === 'ended' && !isCoach, none: state === 'none' && !isCoach, removed: state === 'removed' && !isCoach };
  }

  useEffect(() => {
    if (!supabase || !remote(userId)) return;
    let cancelled = false;
    fetchAll(userId)
      .then((result) => !cancelled && setLoaded({ userId, ...result }))
      .catch((error: unknown) => {
        console.warn('Could not load stacks', error);
        if (!cancelled) setLoaded({ userId, all: [], isCoach: false, ended: false, none: false, removed: false });
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const reload = useCallback(async () => {
    if (!remote(userId)) return;
    try {
      setLoaded({ userId, ...(await fetchAll(userId)) });
    } catch (error) {
      console.warn('Could not refresh stacks', error);
    }
  }, [userId]);

  const demo = !supabase;
  const ready = demo || !remote(userId) || loaded?.userId === userId;
  const all = demo ? [sampleMonth] : loaded && loaded.userId === userId ? loaded.all : [];
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const current = demo ? sampleMonth : (all.find((s) => s.month === month) ?? null);

  const value: Stacks = {
    all,
    current,
    loading: !ready,
    isCoach: !demo && loaded?.userId === userId ? loaded.isCoach : false,
    membershipEnded: !demo && loaded?.userId === userId ? loaded.ended : false,
    noMembership: !demo && loaded?.userId === userId ? loaded.none : false,
    removed: !demo && loaded?.userId === userId ? loaded.removed : false,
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
