import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PersonAvatar } from '@/components/person-avatar';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Body, Card, Heading, IconButton, Row, RowGroup, Screen, Section, SwitchCard } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { SUPPORT_STYLES } from '@/lib/member-data';
import { totalStackedDays, type Side } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { useViewMode } from '@/lib/view-mode';
import { useDisplayName } from '@/lib/use-display-name';

export default function Me() {
  const { user } = useAuth();
  const { data } = useMemberData();
  const name = useDisplayName();
  const { all, current, isCoach, reload } = useStacks();
  const { adminView, setAdminView } = useViewMode();
  // Pick up a role or stack change made in the database without signing out.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const total = totalStackedDays(all, data.checkIns);
  const reminders = Object.keys(data.reminders).length;

  const stackCard = (side: Side) => (
    <Card>
      <Section>My {side === 'inner' ? 'Inner Set' : 'Outer Set'}</Section>
      <View style={styles.tags}>
        {(current?.tasks ?? [])
          .filter((t) => t.side === side)
          .map((t) => (
            <Text key={t.id} style={[styles.tag, side === 'outer' && styles.tagOuter]}>{t.title}</Text>
          ))}
      </View>
    </Card>
  );

  return (
    <Screen>
      <View style={styles.head}>
        <Heading>Profile.</Heading>
        <View style={styles.actions}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push('/edit-profile')} style={styles.edit}>
            <Text style={Type.title}>Edit</Text>
          </PressableScale>
          <IconButton icon="settings" label="Settings" onPress={() => router.push('/me/settings')} />
        </View>
      </View>
      <View style={styles.person}>
        <PersonAvatar peer={user?.id ?? ''} name={name} size={84} color={Colors.gold} />
        <View style={styles.flex}>
          <Text style={Type.section}>{name}</Text>
          <Text style={styles.badge}>{total} total {total === 1 ? 'day' : 'days'} stacked</Text>
        </View>
      </View>
      <View style={styles.list}>
        <Rise index={0}>
          <Card>
            <Section>My why</Section>
            <Body>{data.why || 'Not added yet. Tap Edit to add it.'}</Body>
          </Card>
        </Rise>
        <Rise index={1}>{stackCard('inner')}</Rise>
        <Rise index={2}>{stackCard('outer')}</Rise>
        {isCoach ? (
          <Rise index={3}>
            <SwitchCard
              title="Admin view"
              detail={adminView ? 'You are seeing the app as an admin. Turn this off to see it as a member does.' : 'Turn on to manage sets and members. Only admins see this switch.'}
              value={adminView}
              onChange={setAdminView}
            />
          </Rise>
        ) : null}
        <Rise index={4}>
          <RowGroup>
            <Row label="Support style" value={SUPPORT_STYLES.find((s) => s.id === data.supportStyle)?.title ?? 'Not chosen'} />
            <Row label="Reminder times" value={reminders ? `${reminders} saved` : 'Off'} />
            <Row label="Private reflections" value={data.coachCanReadJournal ? 'Coach Cher can read it' : 'Only you'} last />
          </RowGroup>
        </Rise>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6, alignItems: 'flex-start' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 4 },
  actions: { flexDirection: 'row', gap: 8 },
  edit: { height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: Colors.pill, justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 8, marginTop: 18 },
  badge: { ...Type.label, color: Colors.white, backgroundColor: Colors.ink, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 13, overflow: 'hidden' },
  list: { marginTop: 18, gap: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { ...Type.small, color: Colors.white, backgroundColor: Colors.ink, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, overflow: 'hidden' },
  tagOuter: { color: Colors.ink, backgroundColor: Colors.gold },
});
