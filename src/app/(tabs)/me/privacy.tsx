import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Button, Detail, Heading, Label, Logo, Screen, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { APPLE_SUBSCRIPTION_NOTE, APPLE_SUBSCRIPTIONS_URL, DELETE_ACCOUNT_WARNING } from '@/lib/legal-text';
import { useMemberData } from '@/lib/store';
import { supportUrl } from '@/lib/support';

const RED = '#B91C1C';

export default function Privacy() {
  const { deleteAccount } = useAuth();
  const { data, update } = useMemberData();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  function remove() {
    setError('');
    deleteAccount().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong'));
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Logo size={40} />} />
      <View style={styles.title}>
        <Heading>Privacy and your data.</Heading>
        <Text style={[Type.body, { marginTop: 8 }]}>You’re in control. Change these any time.</Text>
      </View>

      <View style={[styles.box, { marginTop: 18 }]}>
        <Label style={styles.boxTitle}>Your choices</Label>
        <Choice
          title="Coach Cher can read my private journal"
          detail="So she can support you personally."
          value={data.coachCanReadJournal}
          onChange={(v) => update((d) => ({ ...d, coachCanReadJournal: v }))}
        />
        <Choice
          title="Birthday greeting"
          detail="Shares your day and month with Coach Cher."
          value={data.birthdayGreeting}
          onChange={(v) => update((d) => ({ ...d, birthdayGreeting: v }))}
        />
        <Choice
          title="Email tips and news"
          detail="You can unsubscribe from any email too."
          value={data.emailNews}
          onChange={(v) => update((d) => ({ ...d, emailNews: v }))}
          last
        />
      </View>

      <View style={[styles.box, { marginTop: 14 }]}>
        <Label style={styles.boxTitle}>Your data</Label>
        <Link label="Ask for a copy of my data" onPress={() => void Linking.openURL(supportUrl('Copy of my HabitSetters data')).catch(() => undefined)} />
        <Link label="Privacy Policy" onPress={() => router.push({ pathname: '/me/legal', params: { doc: 'privacy' } })} />
        <Link label="Terms" onPress={() => router.push({ pathname: '/me/legal', params: { doc: 'terms' } })} last />
      </View>

      {!!error && <Detail style={styles.error}>{error}</Detail>}

      {confirming ? (
        <View accessibilityViewIsModal style={styles.confirm}>
          <Text style={Type.section}>Delete your account?</Text>
          <Detail style={{ color: Colors.text }}>
            {DELETE_ACCOUNT_WARNING}
          </Detail>
          {Platform.OS === 'ios' ? (
            <Detail style={{ color: Colors.text }}>
              {APPLE_SUBSCRIPTION_NOTE}{' '}
              <Text accessibilityRole="link" style={Type.small} onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL).catch(() => undefined)}>
                Manage subscription
              </Text>
            </Detail>
          ) : null}
          <View style={styles.pair}>
            <Button label="Keep account" variant="outline" onPress={() => setConfirming(false)} style={styles.half} />
            <Button label="Delete" onPress={remove} style={[styles.half, { backgroundColor: RED }]} />
          </View>
        </View>
      ) : (
        <Button label="Delete my account" variant="text" danger onPress={() => setConfirming(true)} style={styles.delete} />
      )}
    </Screen>
  );
}

function Choice({ title, detail, value, onChange, last }: { title: string; detail: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View style={[styles.choice, !last && styles.line]}>
      <View style={styles.flex}>
        <Text style={Type.title}>{title}</Text>
        <Text style={Type.detail}>{detail}</Text>
      </View>
      <PressableScale
        accessibilityRole="switch"
        accessibilityLabel={title}
        accessibilityState={{ checked: value }}
        hitSlop={8}
        onPress={() => onChange(!value)}
        style={[styles.switch, value && { backgroundColor: Colors.gold }]}>
        <View style={[styles.knob, { marginLeft: value ? 22 : 0 }]} />
      </PressableScale>
    </View>
  );
}

function Link({ label, note, onPress, last }: { label: string; note?: string; onPress?: () => void; last?: boolean }) {
  const inner = (
    <>
      <Text style={[Type.title, !onPress && { color: Colors.muted }]}>{label}</Text>
      {note ? <Text style={Type.detail}>{note}</Text> : <Icon name="forward" />}
    </>
  );
  const style = [styles.link, !last && styles.line];
  return onPress ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={style}>{inner}</PressableScale>
  ) : (
    <View accessible style={style}>{inner}</View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { paddingTop: 18, paddingHorizontal: 8 },
  box: { paddingHorizontal: 16, paddingBottom: 4, borderRadius: 20, backgroundColor: Colors.mist },
  boxTitle: { marginTop: 12, marginBottom: 4 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  switch: { width: 54, height: 32, padding: 3, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.ink },
  error: { marginTop: 12, color: Colors.error, textAlign: 'center' },
  delete: { marginTop: 'auto' },
  confirm: { marginTop: 'auto', gap: 10, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20, borderWidth: 2, borderColor: RED },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, height: 52, paddingHorizontal: 0 },
});
