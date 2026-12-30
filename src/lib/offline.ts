// Checks, when the app opens, whether the phone can reach the server. No extra package needed.
// If it can't, the Offline screen shows. While it shows, we keep checking quietly (every few
// seconds, and when the app comes back to the front) and close it by itself once the server answers.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { reachable } from './reachable';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const RECHECK_MS = 10000;

const check = (tries?: number) => reachable(URL, (url, init) => fetch(url, init), tries ? { tries } : undefined);

/** offline is true when the check failed and the member has not chosen to carry on. */
export function useOfflineAtStart() {
  const [offline, setOffline] = useState(false);
  const checking = useRef(false);

  const recheck = useCallback(async (tries?: number) => {
    if (checking.current) return;
    checking.current = true;
    try {
      if (await check(tries)) setOffline(false);
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    check().then((ok) => {
      if (!cancelled && !ok) setOffline(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // While the Offline screen shows, look again now and then, and whenever the app comes back to the front.
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => void recheck(1), RECHECK_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recheck();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [offline, recheck]);

  const retry = useCallback(async () => setOffline(!(await check())), []);
  return { offline, retry, carryOn: () => setOffline(false) };
}
