import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { JoinScreen } from '@/components/payment';
import { StatusScreen } from '@/components/status-screen';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { paymentsEnabled } from '@/lib/purchases';
import { useStacks } from '@/lib/stack-data';
import { APPLE_SUBSCRIPTION_NOTE, APPLE_SUBSCRIPTIONS_URL, DELETE_ACCOUNT_TITLE, DELETE_ACCOUNT_WARNING, REMOVED_NOTICE } from '@/lib/legal-text';
import { supportUrl } from '@/lib/support';

/**
 * Delete my account, for the notices that show instead of the app. Apple requires that anyone who
 * made an account can delete it in the app, including someone who never got a membership.
 */
function useDeleteAccount() {
  const { deleteAccount } = useAuth();
  const remove = () =>
    deleteAccount().catch((e: unknown) => Alert.alert('Couldn’t delete your account', e instanceof Error ? e.message : 'Try again in a moment.'));
  return () =>
    Alert.alert(DELETE_ACCOUNT_TITLE, Platform.OS === 'ios' ? `${DELETE_ACCOUNT_WARNING}\n\n${APPLE_SUBSCRIPTION_NOTE}` : DELETE_ACCOUNT_WARNING, [
      { text: 'Keep account', style: 'cancel' },
      ...(Platform.OS === 'ios' ? [{ text: 'Manage subscription', onPress: () => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL).catch(() => undefined) }] : []),
      { text: 'Delete', style: 'destructive' as const, onPress: () => void remove() },
    ]);
}

export function ErrorNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <StatusScreen
      label="Error"
      badge="alert"
      pills={[
        { width: 150, left: 40, color: Colors.gold, rotate: -14 },
        { width: 190, left: 12, color: Colors.white },
        { width: 220, left: 0, color: Colors.ink },
      ]}
      title="That didn’t go through."
      body="Something went wrong on our side, and it’s not you. Try again, or head back to today."
      primary={{ label: 'Try again', onPress: onRetry }}
      secondary={{ label: 'Go to today', onPress: () => { onRetry(); router.replace('/'); } }}
    />
  );
}

export function SessionNotice({ onLogin }: { onLogin: () => void }) {
  return (
    <StatusScreen
      label="Security"
      badge="lock"
      pills={[
        { width: 160, left: -14, color: Colors.gold },
        { width: 190, left: 12, color: Colors.white },
        { width: 220, left: 0, color: Colors.ink },
      ]}
      title="Please log in again."
      body="For your security, you were logged out after a while away. Log in and you’ll be right back where you left off."
      primary={{ label: 'Log in again', onPress: onLogin }}
    />
  );
}

/** Today's tasks as saved on the phone, with whether each is ticked. */
export function OfflineNotice({ saved, onRetry, onOpenToday }: { saved: { title: string; when: string; done: boolean }[]; onRetry: () => void; onOpenToday: () => void }) {
  return (
    <StatusScreen
      label="Offline"
      badge="offline"
      pills={[
        { width: 120, left: 10, color: Colors.white, dashed: true },
        { width: 160, left: -14, color: Colors.gold },
        { width: 190, left: 12, color: Colors.white },
        { width: 220, left: 0, color: Colors.ink },
      ]}
      title="You’re offline."
      body="No connection right now. You can still tick off today’s sets, and it will sync when you’re back online."
      extra={
        saved.length > 0 ? (
          <View style={styles.saved}>
            <Text style={Type.label}>Saved on this phone</Text>
            {saved.map((t) => (
              <View key={t.title} style={styles.savedRow}>
                <View style={[styles.dot, t.done ? { backgroundColor: Colors.ink } : { borderWidth: 1.5, borderColor: Colors.line }]} />
                <Text style={Type.body}>{t.done ? `${t.title} · done` : `${t.title} · ${t.when}`}</Text>
              </View>
            ))}
          </View>
        ) : null
      }
      primary={{ label: 'Try again', onPress: onRetry }}
      secondary={{ label: 'Open today’s sets', onPress: onOpenToday }}
    />
  );
}

export function MembershipEndedNotice({ stacks, days }: { stacks: number; days: number }) {
  const [renewing, setRenewing] = useState(false);
  const { signOut } = useAuth();
  const { reload } = useStacks();
  const askToDelete = useDeleteAccount();
  if (renewing) return <JoinScreen onBack={() => setRenewing(false)} />;
  return (
    <StatusScreen
      label="Membership"
      badge="clock"
      pills={[
        { width: 160, left: -14, color: Colors.butter },
        { width: 190, left: 12, color: Colors.mist },
        { width: 220, left: 0, color: Colors.mist },
      ]}
      title="Your membership has ended."
      body={
        paymentsEnabled
          ? 'Thank you for building habits with us. Your reflections and progress are safe. Renew to keep building with the community.'
          : 'Thank you for building habits with us. Your reflections and progress are safe. Coach Cher can renew your membership, and everything opens again once she has.'
      }
      extra={
        stacks + days > 0 ? (
          <View style={[styles.saved, styles.stats]}>
            <Stat value={stacks} label="Sets completed" />
            <Stat value={days} label="Days completed" />
          </View>
        ) : null
      }
      primary={paymentsEnabled ? { label: 'Renew membership', onPress: () => setRenewing(true) } : { label: 'Check again', onPress: () => void reload() }}
      secondary={{ label: 'Log out', onPress: () => void signOut().catch(() => undefined) }}
      tertiary={{ label: 'Delete my account', onPress: askToDelete }}
    />
  );
}

export function NoMembershipNotice({ onSignOut }: { onSignOut: () => void }) {
  const [joining, setJoining] = useState(false);
  const askToDelete = useDeleteAccount();
  const { reload } = useStacks();
  if (joining) return <JoinScreen onBack={() => setJoining(false)} />;
  return (
    <StatusScreen
      label="Membership"
      badge="lock"
      pills={[
        { width: 160, left: -14, color: Colors.butter, dashed: true },
        { width: 190, left: 12, color: Colors.mist, dashed: true },
        { width: 220, left: 0, color: Colors.mist },
      ]}
      title="Join HabitSetters."
      body={
        paymentsEnabled
          ? 'Your account is ready, but you do not have a membership yet. Join to see your daily sets and be part of the community. If you were already a member, please contact us with the email address you used.'
          : 'Your account is ready. Coach Cher adds each member herself, and your daily sets and the community open here once she has added you.'
      }
      primary={paymentsEnabled ? { label: 'See membership', onPress: () => setJoining(true) } : { label: 'Check again', onPress: () => void reload() }}
      secondary={{ label: 'Log out', onPress: onSignOut }}
      tertiary={{ label: 'Delete my account', onPress: askToDelete }}
    />
  );
}

/**
 * Shown to a member the coach removed from the community. Removing a member doesn't cancel their
 * Apple subscription (only they can), so this says how to cancel it and that refunds go through Apple.
 */
export function RemovedNotice({ onSignOut }: { onSignOut: () => void }) {
  const askToDelete = useDeleteAccount();
  const manage = () => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL).catch(() => undefined);
  const contact = () => void Linking.openURL(supportUrl('My HabitSetters access')).catch(() => undefined);
  return (
    <StatusScreen
      label="Membership"
      badge="lock"
      pills={[
        { width: 160, left: -14, color: Colors.mist, dashed: true },
        { width: 190, left: 12, color: Colors.mist, dashed: true },
        { width: 220, left: 0, color: Colors.mist },
      ]}
      title="Your access has ended."
      body={REMOVED_NOTICE}
      primary={Platform.OS === 'ios' ? { label: 'Manage subscription', onPress: manage } : { label: 'Contact us', onPress: contact }}
      secondary={{ label: 'Log out', onPress: onSignOut }}
      tertiary={{ label: 'Delete my account', onPress: askToDelete }}
    />
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={Type.detail}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  saved: { marginTop: 20, marginHorizontal: 8, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.mist, gap: 10 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stats: { flexDirection: 'row' },
  stat: { flex: 1 },
  statValue: { fontFamily: Fonts.section, fontSize: 20, lineHeight: 26, color: Colors.ink },
});
