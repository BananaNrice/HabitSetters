// Checks once, when the app opens, whether the phone can reach the server. No extra package needed.
import { useCallback, useEffect, useState } from 'react';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

async function reachable(): Promise<boolean> {
  if (!URL) return true; // demo mode has no server to reach
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 5000);
  try {
    // Any answer, even an error page, means the network works. Only a failed request counts as offline.
    await fetch(`${URL}/auth/v1/health`, { method: 'GET', signal: stop.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** offline is true when the first check failed and the member has not chosen to carry on. */
export function useOfflineAtStart() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let cancelled = false;
    reachable().then((ok) => {
      if (!cancelled) setOffline(!ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const retry = useCallback(async () => setOffline(!(await reachable())), []);
  return { offline, retry, carryOn: () => setOffline(false) };
}
