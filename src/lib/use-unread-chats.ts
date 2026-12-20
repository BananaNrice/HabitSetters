// Whether the signed-in person has any chat with a message they haven't read yet.
// Drives the dot on the Community tab (Messages for the coach). It uses the same inbox and read
// state as the chat list, so the dot clears as soon as the chat is opened and marked read.
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import { loadInbox } from './chat';
import { useStacks } from './stack-data';
import { supabase } from './supabase';
import { useLive } from './use-live';

export function useUnreadChats(): boolean {
  const { user } = useAuth();
  const { isCoach, loading } = useStacks();
  const me = user?.id ?? '';
  const ready = Boolean(me && !loading);
  const [unread, setUnread] = useState(false);

  const refresh = useCallback(() => {
    const client = supabase;
    if (!client || !ready) return;
    loadInbox(client, me, isCoach)
      .then((inbox) => setUnread(inbox.some((row) => row.unread)))
      // Keep the last answer; the next refresh tries again.
      .catch(() => undefined);
  }, [ready, me, isCoach]);

  // Live: a new message to this person, or this person reading a chat on any phone.
  useLive(
    ready ? `unread:${me}` : '',
    isCoach
      ? [{ table: 'direct_messages' }, { table: 'chat_reads', filter: `user_id=eq.${me}` }]
      : [
          { table: 'direct_messages', filter: `member_id=eq.${me}` },
          { table: 'member_messages', filter: `recipient_id=eq.${me}` },
          { table: 'chat_reads', filter: `user_id=eq.${me}` },
        ],
    refresh,
  );

  useEffect(() => {
    refresh();
    // A slow backup in case live updates are not getting through, and a check on coming back to the app.
    const timer = setInterval(refresh, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [refresh]);

  // Signed out, or roles still loading: no dot.
  return ready && unread;
}
