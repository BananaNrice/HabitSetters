// Member data. With Supabase configured it is loaded from the database when the member signs in
// and every change is sent back; a copy is also kept on the phone so the app opens instantly
// and works if the network is down. In demo mode it is saved on the phone only.
import './install-storage';
import { createContext, use, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Alert } from 'react-native';

import { emptyMemberData, parseMemberData, type MemberData } from './member-data';
import { applyOps, loadRemote } from './remote';
import { clearStackCache } from './stack-cache';
import { supabase } from './supabase';
import { diffMemberData } from './sync';

const storageKey = (userId: string) => `member-data:${userId}`;

export function clearMemberData(userId: string) {
  localStorage.removeItem(storageKey(userId));
  clearStackCache(userId);
}

type Store = {
  data: MemberData;
  /** True while the member's saved data is being fetched after signing in. */
  loading: boolean;
  update: (change: (data: MemberData) => MemberData) => void;
};

type State = { userId: string | null; data: MemberData; loading: boolean };

const StoreContext = createContext<Store | null>(null);

const isRemote = (userId: string | null): userId is string => Boolean(supabase && userId && userId !== 'demo');

const load = (userId: string | null): State => ({
  userId,
  data: userId ? parseMemberData(localStorage.getItem(storageKey(userId))) : emptyMemberData,
  loading: isRemote(userId),
});

export function MemberDataProvider({ userId, reloadKey, children }: PropsWithChildren<{ userId: string | null; reloadKey?: string }>) {
  const [state, setState] = useState(() => load(userId));
  // Load the new member's data during render when the user changes.
  if (state.userId !== userId) setState(load(userId));

  // The newest state, so two changes in the same moment build on each other.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  const warned = useRef(false);

  useEffect(() => {
    if (!supabase || !isRemote(userId)) return;
    const client = supabase;
    let cancelled = false;
    loadRemote(client, userId)
      .then((data) => {
        if (cancelled) return;
        localStorage.setItem(storageKey(userId), JSON.stringify(data));
        const next = { userId, data, loading: false };
        latest.current = next;
        setState(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Offline or a problem: carry on with the copy saved on this phone.
        console.warn('Could not load saved data', error);
        setState((current) => ({ ...current, loading: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  function warn(message: string) {
    if (warned.current) return;
    warned.current = true;
    Alert.alert('Not saved', message);
  }

  function update(change: (data: MemberData) => MemberData) {
    const current = latest.current;
    if (!userId || current.userId !== userId) return;
    const data = change(current.data);
    const next = { ...current, data };
    latest.current = next;
    setState(next);
    localStorage.setItem(storageKey(userId), JSON.stringify(data));

    if (!supabase || !isRemote(userId)) return;
    const ops = diffMemberData(current.data, data);
    if (ops.length === 0) return;
    applyOps(supabase, userId, ops).catch((error: unknown) => {
      console.warn('Could not save', error);
      const message = error instanceof Error ? error.message : '';
      // Row Level Security refuses writes from members without an active membership.
      warn(
        /row-level security/i.test(message)
          ? 'Your membership is not active yet, so this was not saved to your account.'
          : 'We could not save that to your account. Check your connection and try again.',
      );
    });
  }

  return <StoreContext value={{ data: state.data, loading: state.loading, update }}>{children}</StoreContext>;
}

export function useMemberData() {
  const store = use(StoreContext);
  if (!store) throw new Error('useMemberData must be used inside MemberDataProvider');
  return store;
}
