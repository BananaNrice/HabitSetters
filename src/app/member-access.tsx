// Coach only: Member access. Cher gives a membership to someone who paid her directly (on her
// website), using the email they signed up with. If nobody has signed up with that email yet, it
// waits as an invite and starts when they do. She can also extend or end the access she gave.
// Hidden unless the build sets EXPO_PUBLIC_MANUAL_MEMBERSHIPS=1 (see src/lib/member-access.ts).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Rise } from '@/components/rise';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Body, Button, Card, Heading, Logo, Option, Screen, Section, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import {
  accessLine,
  canManage,
  dayKeyOf,
  endAccess,
  giveAccess,
  giveMessage,
  LENGTHS,
  loadAccessSwitch,
  loadMemberAccess,
  manualMembershipsEnabled,
  newEndDay,
  shortDate,
  type AccessRow,
  type Length,
} from '@/lib/member-access';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function MemberAccess() {
  const { isCoach } = useStacks();
  const today = dayKeyOf(useToday());
  const [switchOn, setSwitchOn] = useState<boolean | null>(null);
  const [rows, setRows] = useState<AccessRow[] | null>(null);
  const [problem, setProblem] = useState('');
  const [email, setEmail] = useState('');
  const [length, setLength] = useState<Length>('year');
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const usable = manualMembershipsEnabled && isCoach && Boolean(supabase);

  const refresh = useCallback(async () => {
    if (!usable || !supabase) return;
    try {
      const [on, found] = await Promise.all([loadAccessSwitch(supabase), loadMemberAccess(supabase)]);
      setSwitchOn(on);
      setRows(found);
      setProblem('');
    } catch {
      setProblem('Could not load member access. Check your connection and open this page again.');
    }
  }, [usable]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const clean = email.trim().toLowerCase();
  const existing = rows?.find((r) => r.email === clean);
  const ends = newEndDay(today, length, existing && canManage(existing) ? existing.ends_on : null);

  async function give(target: string, until: string) {
    if (!supabase) return;
    setBusy(target);
    setResult(null);
    try {
      const outcome = await giveAccess(supabase, target, until);
      const message = giveMessage(outcome, target, until);
      setResult(message);
      if (message.ok && target === clean) setEmail('');
      await refresh();
    } catch (error) {
      setResult({ ok: false, text: error instanceof Error ? error.message : 'Access was not given. Please try again.' });
    } finally {
      setBusy(null);
    }
  }

  function extend(row: AccessRow) {
    const name = row.display_name ?? row.email;
    Alert.alert(`Extend ${name}?`, `Access now ends ${shortDate(row.ends_on)}. The extra time is added from then.`, [
      ...LENGTHS.map((l) => {
        const until = newEndDay(today, l.id, row.ends_on);
        return { text: `${l.label}, until ${shortDate(until)}`, onPress: () => void give(row.email, until) };
      }),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  function end(row: AccessRow) {
    const name = row.display_name ?? row.email;
    const body = row.pending
      ? `The invite for ${row.email} is cancelled. If they sign up later, they will not have access.`
      : `${name} loses access to the app today. Their account, reflections and progress are kept.`;
    Alert.alert(row.pending ? 'Cancel this invite?' : `End access for ${name}?`, body, [
      { text: 'Keep', style: 'cancel' },
      {
        text: row.pending ? 'Cancel invite' : 'End access',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          setBusy(row.email);
          setResult(null);
          try {
            await endAccess(supabase, row.email);
            await refresh();
          } catch (error) {
            setResult({ ok: false, text: error instanceof Error ? error.message : 'Could not end access. Please try again.' });
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  }

  if (!usable) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} right={<Logo />} />
        <Card style={styles.gap}>
          <Section>Not available</Section>
          <Body>Member access is not part of this version of the app.</Body>
        </Card>
      </Screen>
    );
  }

  const validEmail = EMAIL.test(clean);
  const shown = rows ?? [];

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Text style={styles.badge}>Admin</Text>} />
      <View style={styles.title}>
        <Heading>Member access.</Heading>
        <Body>Give access to someone who paid you directly. Use the email they signed up with in the app, or the one they will sign up with.</Body>
      </View>

      {switchOn === false ? (
        <Card style={styles.gap}>
          <Section>Member access is turned off</Section>
          <Body>New members join in the app now. Access you already gave keeps working until it ends.</Body>
        </Card>
      ) : (
        <View style={styles.form}>
          <Field
            label="Member's email"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setResult(null);
            }}
            error={validEmail ? '' : 'Enter a valid email address'}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="emailAddress"
            placeholder="name@example.com"
          />
          <View accessibilityRole="radiogroup" style={styles.lengths}>
            {LENGTHS.map((l) => (
              <Option
                key={l.id}
                title={l.label}
                detail={`Until ${shortDate(newEndDay(today, l.id, existing && canManage(existing) ? existing.ends_on : null))}`}
                selected={length === l.id}
                onPress={() => setLength(l.id)}
              />
            ))}
          </View>
          {existing && canManage(existing) && existing.ends_on > today ? (
            <Text style={Type.detail}>This person already has access until {shortDate(existing.ends_on)}, so the time is added from then.</Text>
          ) : null}
          <Button
            label={existing && canManage(existing) ? 'Extend access' : 'Give access'}
            disabled={!validEmail || busy !== null || switchOn === null}
            loading={busy === clean}
            onPress={() => void give(clean, ends)}
          />
        </View>
      )}

      {result ? (
        <Text accessibilityLiveRegion="polite" style={[Type.detail, styles.result, { color: result.ok ? Colors.success : Colors.error }]}>
          {result.text}
        </Text>
      ) : null}

      <Section style={styles.listHead}>People with access</Section>
      {problem ? (
        <Card>
          <Section>Something went wrong</Section>
          <Body>{problem}</Body>
        </Card>
      ) : rows === null ? (
        <SkeletonGroup label="Loading member access">
          {[0, 1, 2].map((i) => <SkeletonRow key={i} circle={0} />)}
        </SkeletonGroup>
      ) : shown.length === 0 ? (
        <Card>
          <Section>Nobody yet</Section>
          <Body>People you give access to appear here.</Body>
        </Card>
      ) : (
        shown.map((row, i) => (
          <Rise index={i} key={`${row.pending ? 'invite' : 'member'}-${row.email}`}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={Type.title}>{row.display_name ?? row.email}</Text>
                {row.display_name ? <Text numberOfLines={1} style={Type.detail}>{row.email}</Text> : null}
                <Text style={Type.label}>{accessLine(row, today)}</Text>
              </View>
              {canManage(row) && switchOn ? (
                <View style={styles.actions}>
                  {!row.pending ? <Button label="Extend" variant="outline" disabled={busy !== null} onPress={() => extend(row)} style={styles.small} /> : null}
                  {row.pending || row.ends_on > today ? (
                    <Button label={row.pending ? 'Cancel' : 'End'} variant="text" danger disabled={busy !== null} loading={busy === row.email} onPress={() => end(row)} style={styles.small} />
                  ) : null}
                </View>
              ) : null}
            </View>
          </Rise>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  gap: { marginTop: 18 },
  title: { marginTop: 18, paddingHorizontal: 8, gap: 4 },
  badge: { ...Type.small, backgroundColor: Colors.gold, color: Colors.ink, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 22, overflow: 'hidden' },
  form: { marginTop: 18, gap: 12 },
  lengths: { gap: 10 },
  result: { marginTop: 12, paddingHorizontal: 8 },
  listHead: { marginTop: 26, marginBottom: 6, paddingLeft: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  small: { height: 36, minWidth: 64, paddingHorizontal: 12 },
});
