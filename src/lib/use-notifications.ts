// Keeps this phone's notifications in step with the member: reminders rescheduled whenever
// their times, check-ins or stack change, permission asked after sign-in, the push token kept
// saved, and a tap on a push opens chat.
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from './auth';
import { applyReminders, registerPushToken, watchPushToken } from './notifications';
import { planReminders } from './reminders';
import { useStacks } from './stack-data';
import { useMemberData } from './store';
import { supabase } from './supabase';
import { useViewMode } from './view-mode';

export function useNotifications() {
  const { user } = useAuth();
  const { data } = useMemberData();
  const { all, isCoach } = useStacks();
  const { setAdminView } = useViewMode();
  const userId = user?.id ?? null;

  const savedKey = JSON.stringify(data.reminders);
  const checkKey = data.checkIns.length;
  const stackKey = all.map((s) => `${s.month}:${s.tasks.map((t) => t.side).join('')}`).join(',');

  // Reminders: the first time the member turns them on, this is also where the phone asks permission.
  useEffect(() => {
    if (!userId || isCoach) return;
    const plan = planReminders({ saved: data.reminders, stacks: all, checkIns: data.checkIns, now: new Date() });
    applyReminders(plan, true).catch((error: unknown) => console.warn('Could not schedule reminders', error));
    // The keys stand for the saved times, the check-ins and the stacks; the objects change every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isCoach, savedKey, checkKey, stackKey]);

  // Push: right after sign-in the phone asks for permission (members and the coach), and the
  // token is saved straight away. It is checked again each time the app comes back to the front,
  // so turning notifications on later in Settings works, and saved whenever the phone changes it.
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || userId === 'demo-user' || Platform.OS === 'web') return;
    const save = (ask: boolean) => registerPushToken(client, ask).catch((error: unknown) => console.warn('Could not save push token', error));
    save(true);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') save(false);
    });
    // Only a token the phone really changed is saved; see watchPushToken.
    const tokens = watchPushToken(client);
    return () => {
      appState.remove();
      tokens.remove();
    };
  }, [userId]);

  // A tap on an announcement or message opens the right page.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (kind: unknown, to: unknown, peer: unknown) => {
      if (kind === 'announcement') router.push('/announcements');
      if (kind === 'report') {
        setAdminView(true);
        router.push('/admin-messages');
      }
      if (kind === 'chat_report') router.push('/chat-reports');
      if (kind === 'message') {
        // Newer messages name who wrote, so the tap opens that conversation straight away.
        if (typeof peer === 'string' && (peer === 'coach' || /^[0-9a-f-]{36}$/i.test(peer))) {
          router.push({ pathname: '/chat/[peer]', params: { peer } });
        } else if (to === 'coach') {
          setAdminView(true);
          router.push('/admin-messages');
        } else router.push('/community');
      }
    };
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const info = response.notification.request.content.data;
      open(info?.kind, info?.to, info?.peer);
    });
    return () => sub.remove();
  }, [setAdminView]);
}
