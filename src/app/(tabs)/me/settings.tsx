import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Rise } from '@/components/rise';
import { Button, Detail, Footer, Heading, IconButton, Logo, Row, RowGroup, Screen, SwitchCard } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { PressableScale } from '@/components/pressable-scale';
import { Icon } from '@/components/icons';
import { useAuth } from '@/lib/auth';
import { loadPrefs, savePrefs, type PushPrefs } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { supportUrl } from '@/lib/support';
import { useStacks } from '@/lib/stack-data';
import { useViewMode } from '@/lib/view-mode';
import { paymentsEnabled } from '@/lib/purchases';

export default function Settings() {
  const { signOut, user } = useAuth();
  const userId = user?.id;
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  useEffect(() => {
    if (!supabase || !userId || userId === 'demo-user') return;
    loadPrefs(supabase, userId).then(setPrefs).catch(() => undefined);
  }, [userId]);
  function choose(next: PushPrefs) {
    const before = prefs;
    setPrefs(next);
    if (supabase && userId) savePrefs(supabase, userId, next).catch(() => { setPrefs(before); setError('Could not save that. Check your connection.'); });
  }

  const { isCoach } = useStacks();
  const { setAdminView } = useViewMode();
  const [error, setError] = useState('');

  const run = (action: () => Promise<void>) => () => {
    setError('');
    action().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong'));
  };

  return (
    <Screen>
      <View style={styles.head}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
        <Heading style={styles.flex}>Settings.</Heading>
        <Logo size={36} />
      </View>
      <Rise index={0}>
        <Text accessibilityRole="header" style={styles.group}>Account</Text>
        <RowGroup>
          <Row label="Edit profile" onPress={() => router.push('/edit-profile')} />
          <Row label="Change password" onPress={() => router.push('/me/password')} last />
        </RowGroup>
      </Rise>
      <Rise index={1}>
        <Text accessibilityRole="header" style={styles.group}>Notifications</Text>
        <RowGroup>
          <Row label="Reminder times" onPress={() => router.push('/reminders')} last />
        </RowGroup>
        {prefs ? (
          <View style={styles.switches}>
            <SwitchCard title="Announcements" detail="A push when your coach posts to everyone." value={prefs.announcements} onChange={(on) => choose({ ...prefs, announcements: on })} />
            <SwitchCard title="Individual messages" detail="A push when your coach messages you." value={prefs.messages} onChange={(on) => choose({ ...prefs, messages: on })} />
          </View>
        ) : null}
      </Rise>
      <Rise index={2}>
        <Text accessibilityRole="header" style={styles.group}>Membership</Text>
        <PressableScale accessibilityRole="button" onPress={() => router.push('/payment')} style={styles.membership}>
          <Text style={[Type.title, styles.flex]}>Payment and membership</Text>
          {paymentsEnabled ? null : <Text style={[Type.detail, { color: Colors.ink }]}>Not available</Text>}
        </PressableScale>
      </Rise>
      {isCoach ? (
        <PressableScale accessibilityRole="button" onPress={() => { setAdminView(true); router.replace('/admin-today'); }} style={styles.coach}>
          <View style={styles.flex}>
            <Text style={Type.title}>Coach tools</Text>
            <Text style={Type.label}>Only visible to coaches</Text>
          </View>
          <Icon name="forward" />
        </PressableScale>
      ) : null}
      <Rise index={4}>
        <Text accessibilityRole="header" style={styles.group}>Support</Text>
        <RowGroup>
          <Row label="Community guidelines" onPress={() => router.push({ pathname: '/me/legal', params: { doc: 'guidelines' } })} />
          <Row label="Blocked members" onPress={() => router.push('/me/blocked')} />
          <Row label="Contact support" onPress={() => Linking.openURL(supportUrl()).catch(() => setError('Could not open your email app.'))} />
          <Row label="Privacy" onPress={() => router.push('/me/privacy')} last />
        </RowGroup>
      </Rise>
      {!!error && <Detail style={styles.error}>{error}</Detail>}
      <Footer>
        <Button label="Log out" variant="outline" onPress={run(signOut)} />
              </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switches: { gap: 8, marginTop: 8 },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  group: { ...Type.small, color: Colors.muted, marginTop: 14, marginBottom: 6, marginHorizontal: 8 },
  membership: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 18, borderRadius: 22, backgroundColor: Colors.gold },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, marginTop: 8, paddingHorizontal: 18, borderRadius: 22, backgroundColor: Colors.mist },
  error: { marginTop: 12, color: Colors.error, textAlign: 'center' },
});
