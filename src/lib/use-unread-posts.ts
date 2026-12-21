// Whether the coach has shared a resource this member has not opened yet. Drives the dot on the
// Sets tab. The coach never gets the dot, since the resources are her own.
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import { loadPostIds, loadReadPostIds, unreadPostIds } from './post-reads';
import { useStacks } from './stack-data';
import { supabase } from './supabase';
import { useLive } from './use-live';

export function useUnreadPosts(): boolean {
  const { user } = useAuth();
  const { isCoach, loading } = useStacks();
  const me = user?.id ?? '';
  const ready = Boolean(me && me !== 'demo' && !loading && !isCoach);
  const [unread, setUnread] = useState(false);

  const refresh = useCallback(() => {
    const client = supabase;
    if (!client || !ready) return;
    Promise.all([loadPostIds(client), loadReadPostIds(client, me)])
      .then(([ids, read]) => setUnread(unreadPostIds(ids, read).length > 0))
      // Keep the last answer; the next refresh tries again.
      .catch(() => undefined);
  }, [ready, me]);

  // Live: this member opening a resource on any phone.
  useLive(ready ? `unread-posts:${me}` : '', [{ table: 'post_reads', filter: `user_id=eq.${me}` }], refresh);

  useEffect(() => {
    refresh();
    // New resources are checked every few minutes and on coming back to the app.
    const timer = setInterval(refresh, 180000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [refresh]);

  return ready && unread;
}
