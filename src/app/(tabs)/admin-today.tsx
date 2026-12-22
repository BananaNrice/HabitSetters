import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminHeader, Dots, SegmentBox, StatTile } from '@/components/admin-ui';
import { Icon } from '@/components/icons';
import { PersonAvatar } from '@/components/person-avatar';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { NudgeSheet } from '@/components/nudge-sheet';
import { Body, Button, Card, Chip, Heading, Screen, Section } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/member-data';
import { loadNudged, sendNudge } from '@/lib/nudges';
import { manualMembershipsEnabled } from '@/lib/member-access';
import { loadAdminToday } from '@/lib/remote';
import { isReflectDay, lastPracticeDay } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { adminDay } from '@/lib/sync';
import { useDisplayName } from '@/lib/use-display-name';
import { useToday } from '@/lib/use-today';
import { useViewMode } from '@/lib/view-mode';

type Loaded = Awaited<ReturnType<typeof loadAdminToday>>;

export default function AdminToday() {
  const { user } = useAuth();
  const name = useDisplayName();
  const { current, isCoach } = useStacks();
  const { setAdminView } = useViewMode();
  const today = useToday();
  const day = dayKey(today);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState('');
  const [filter, setFilter] = useState<'all' | 'open'>('all');
  const [nudged, setNudged] = useState<Set<string>>(new Set());
  const [nudging, setNudging] = useState<{ id: string; name: string } | null>(null);
  const [sentTo, setSentTo] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!supabase || !user || !isCoach) return;
      loadAdminToday(supabase, user.id, day)
        .then((found) => {
          setLoaded(found);
          setProblem('');
        })
        .catch(() => setProblem('Could not load members. Check your connection and open this page again.'));
      // Who was already nudged today. If this fails the buttons still show; the server keeps the limit.
      loadNudged(supabase)
        .then(setNudged)
        .catch(() => undefined);
    }, [user, isCoach, day]),
  );

  const nudge = async (memberId: string, note: string) => {
    if (!supabase) throw new Error('The nudge did not send. Check your connection and try again.');
    await sendNudge(supabase, memberId, note);
    setNudged((before) => new Set(before).add(memberId));
    setSentTo(nudging?.name.split(/\s+/)[0] ?? 'them');
    setNudging(null);
  };

  const summary = adminDay(loaded?.members ?? [], loaded?.checkIns ?? [], current?.tasks ?? [], day);
  const shown = summary.members.filter((m) => filter === 'all' || !(m.inner && m.outer));
  const dayLine = [
    today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    current?.topic,
    isReflectDay(today) ? 'reflect days' : `day ${today.getDate()} of ${lastPracticeDay(today)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const reflections = loaded?.reflections ?? 0;

  return (
    <Screen>
      <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
      <View style={styles.title}>
        <Heading>Today.</Heading>
        <Text style={Type.body}>{dayLine}</Text>
      </View>
      <View style={styles.tiles}>
        <StatTile value={summary.checkedIn} of={summary.total} label="Checked in" tone="ink" />
        <StatTile value={summary.innerDone} label="Inner done" tone="mist" />
        <StatTile value={summary.outerDone} label="Outer done" tone="gold" />
      </View>
      <View accessible style={styles.reflections}>
        <Icon name="document" />
        <Text style={[Type.title, styles.flex]}>
          {reflections === 0 ? 'No new reflections today' : `${reflections} new ${reflections === 1 ? 'reflection' : 'reflections'} today`}
        </Text>
      </View>

      {manualMembershipsEnabled ? (
        <PressableScale accessibilityRole="button" accessibilityLabel="Member access, add people who paid you directly" onPress={() => router.push('/member-access')} style={styles.access}>
          <View style={styles.flex}>
            <Text style={Type.title}>Member access</Text>
            <Text style={Type.detail}>Add people who paid you directly</Text>
          </View>
          <Icon name="forward" />
        </PressableScale>
      ) : null}

      {sentTo ? (
        <Text accessibilityLiveRegion="polite" style={[Type.detail, styles.sent]}>
          Nudge sent to {sentTo}.
        </Text>
      ) : null}

      <View style={styles.listHead}>
        <Section>Members</Section>
        <SegmentBox>
          <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Not done" selected={filter === 'open'} onPress={() => setFilter('open')} />
        </SegmentBox>
      </View>

      {problem ? (
        <Card>
          <Section>Something went wrong</Section>
          <Body>{problem}</Body>
        </Card>
      ) : !loaded ? (
        <SkeletonGroup label="Loading members">
          {[0, 1, 2, 3, 4].map((i) => <SkeletonRow key={i} circle={40} />)}
        </SkeletonGroup>
      ) : summary.total === 0 ? (
        <Card>
          <Section>No members yet</Section>
          <Body>Members with an active membership will appear here.</Body>
        </Card>
      ) : (
        shown.map((m, i) => {
          const stacked = m.inner && m.outer;
          return (
            <Rise index={i} key={m.id}>
              <View style={styles.member}>
                <PersonAvatar peer={m.id} name={m.name} size={40} color={stacked ? Colors.butter : Colors.pill} />
                <View style={styles.flex}>
                  <PressableScale accessibilityRole="link" accessibilityLabel={`Open ${m.name}`} onPress={() => router.push({ pathname: '/admin-member', params: { id: m.id } })} style={styles.nameLink}>
                    <Text numberOfLines={1} style={[Type.title, styles.nameText]}>{m.name}</Text>
                  </PressableScale>
                  <Text style={Type.label}>{m.daysStacked} {m.daysStacked === 1 ? 'day' : 'days'} completed</Text>
                </View>
                <Dots inner={m.inner} outer={m.outer} />
                {stacked ? (
                  <Text style={[Type.small, styles.stacked]}>Done</Text>
                ) : nudged.has(m.id) ? (
                  <Text accessibilityLabel={`${m.name} was nudged today`} style={[Type.small, styles.stacked]}>Nudged</Text>
                ) : (
                  <Button label="Nudge" onPress={() => setNudging({ id: m.id, name: m.name })} style={styles.nudge} />
                )}
              </View>
            </Rise>
          );
        })
      )}
      <NudgeSheet member={nudging} onSend={nudge} onClose={() => setNudging(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { marginTop: 18, paddingHorizontal: 8, gap: 4 },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  access: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, marginTop: 10, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist },
  reflections: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 6, paddingLeft: 8 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  nameLink: { alignSelf: 'flex-start', minHeight: 24 },
  nameText: { textDecorationLine: 'underline' },
  stacked: { minWidth: 72, textAlign: 'center' },
  nudge: { height: 36, minWidth: 72, paddingHorizontal: 12 },
  sent: { marginTop: 12, paddingHorizontal: 8, color: Colors.success },
});
