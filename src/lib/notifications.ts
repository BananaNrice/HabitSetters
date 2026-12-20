// Notifications on the phone: the daily reminders (scheduled here, no server) and the
// push token the server uses to tell members about announcements and messages.
import type { SupabaseClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { PlannedReminder } from './reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

const REMINDER_KIND = 'reminder';

/** True when the member allows notifications. Asks once, the first time it is needed. */
export async function ensurePermission(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || !current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replaces every scheduled reminder with the new plan. An empty plan turns them all off. */
export async function applyReminders(plan: PlannedReminder[], ask: boolean) {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((n) => n.content.data?.kind === REMINDER_KIND).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (plan.length === 0 || !(await ensurePermission(ask))) return;
  for (const item of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.key,
      content: { title: item.title, body: item.body, data: { kind: REMINDER_KIND } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at },
    });
  }
}

/**
 * Saves this phone's push token for the signed-in person, member or coach. With ask, the phone
 * asks for permission if it has not been asked yet (right after sign-in). Without it, the token
 * is only saved when permission is already on, such as after it is turned on in Settings.
 * Quietly does nothing where push is not possible.
 */
export async function registerPushToken(client: SupabaseClient, ask = false) {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  if (!(await ensurePermission(ask))) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) return;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await client.rpc('register_push_token', { new_token: token });
  if (error) throw new Error(error.message);
}

/** Stops this member's pushes on this phone. Called when they log out. */
export async function forgetPushToken(client: SupabaseClient) {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await client.rpc('forget_push_token', { old_token: token });
  } catch {
    // Logging out must never fail because of this.
  }
}

export type PushPrefs = { announcements: boolean; messages: boolean };

export async function loadPrefs(client: SupabaseClient, userId: string): Promise<PushPrefs> {
  const { data, error } = await client.from('notification_prefs').select('announcements, messages').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return { announcements: data?.announcements ?? true, messages: data?.messages ?? true };
}

export async function savePrefs(client: SupabaseClient, userId: string, prefs: PushPrefs) {
  const { error } = await client.from('notification_prefs').upsert({ user_id: userId, ...prefs, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
