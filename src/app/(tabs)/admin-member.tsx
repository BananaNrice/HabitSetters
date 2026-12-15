import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button, IconButton, Body, Card, Heading, Screen, Section } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { SUPPORT_STYLES, initials } from '@/lib/member-data';
import { removeMember, REMOVE_WARNING } from '@/lib/moderation';
import { loadAdminMember } from '@/lib/remote';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { memberStats } from '@/lib/sync';
import { useToday } from '@/lib/use-today';

const EFFORT: Record<string, string> = { easy: 'easy', ok: 'some days', hard: 'hard' };
const HELPED: Record<string, string> = { yes: 'yes', some: 'somewhat', no: 'not really' };

type Loaded = Awaited<ReturnType<typeof loadAdminMember>>;

const short = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default function AdminMember() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { all, isCoach } = useStacks();
  const today = useToday();
  const month = today.toLocaleDateString('en-CA').slice(0, 7);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!supabase || !id || !isCoach) return;
      loadAdminMember(supabase, id)
        .then((found) => {
          setLoaded(found);
          setProblem('');
        })
        .catch(() => setProblem('Could not load this member. Check your connection and try again.'));
    }, [id, isCoach]),
  );

  function remove() {
    if (!supabase || !id || !person) return;
    Alert.alert(`Remove ${person.display_name}?`, REMOVE_WARNING, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeMember(supabase!, id);
            router.back();
          } catch {
            setProblem('Could not remove this member. Try again.');
          }
        },
      },
    ]);
  }

  const person = loaded?.profile;
  const first = person?.display_name.split(' ')[0] ?? 'They';
  const stats = loaded ? memberStats(all, loaded.checkIns, month) : null;
  const style = SUPPORT_STYLES.find((s) => s.id === person?.support_style)?.title;
  const birthday = loaded?.birthdayShared && person ? short(person.date_of_birth.slice(5).padStart(10, '2000-')) : '';
  const since = loaded ? short(loaded.startsOn ?? person?.created_at ?? '') : '';
  const sub = [loaded && since ? `Member since ${since}` : '', birthday ? `Birthday ${birthday}` : ''].filter(Boolean).join(' · ');

  return (
    <Screen>
      <View style={styles.top}>
        <IconButton icon="back" label="Back to today" onPress={() => router.back()} />
        <Text style={styles.badge}>Admin</Text>
      </View>

      {problem ? (
        <Card style={{ marginTop: 18 }}>
          <Section>something went wrong</Section>
          <Body>{problem}</Body>
        </Card>
      ) : person && stats ? (
        <>
          <View style={styles.who}>
            <View style={styles.avatar}>
              <Text style={styles.initials}>{initials(person.display_name)}</Text>
            </View>
            <View style={styles.flex}>
              <Heading>{person.display_name.toLowerCase()}.</Heading>
              {sub ? <Text style={Type.detail}>{sub}</Text> : null}
            </View>
          </View>

          {person.why ? (
            <View style={styles.why}>
              <Text style={[Type.label, { color: Colors.ink }]}>Their why</Text>
              <Text style={[Type.title, { marginTop: 4 }]}>“{person.why}”</Text>
            </View>
          ) : null}

          <View style={styles.tiles}>
            <Tile value={stats.total} label="days stacked" dark />
            <Tile value={stats.month} label="this month" />
            <Tile value={`${stats.inner} / ${stats.outer}`} label="inner / outer" />
          </View>

          {style ? (
            <View style={styles.block}>
              <Text style={Type.label}>Support style</Text>
              <View style={styles.chips}>
                <Text style={[styles.chip, styles.chipOn]}>{style}</Text>
              </View>
            </View>
          ) : null}

          {loaded?.monthly ? (
            <View style={styles.entry}>
              <Text style={Type.label}>Monthly check-in · {loaded.monthly.month}</Text>
              <Text style={Type.body}>
                Overall {loaded.monthly.overall} of 5. Consistency: {EFFORT[loaded.monthly.effort] ?? loaded.monthly.effort}. Reminders helped: {HELPED[loaded.monthly.reminders] ?? loaded.monthly.reminders}.
              </Text>
              {loaded.monthly.note ? <Text style={Type.body}>“{loaded.monthly.note}”</Text> : null}
            </View>
          ) : null}

          {loaded?.entry ? (
            <View style={styles.entry}>
              <Text style={Type.label}>{loaded.entry.shared_with_community ? 'Shared reflection' : 'Reflection'} · {short(loaded.entry.day)}</Text>
              <Text style={Type.body}>“{loaded.entry.body}”</Text>
              <Text style={Type.detail}>
                {loaded.entry.shared_with_community ? `${first} shared this with the community.` : `${first} turned on reflection sharing with you.`}
              </Text>
            </View>
          ) : null}

          <Button label="Remove from the community" variant="text" danger onPress={remove} style={styles.remove} />
        </>
      ) : null}
    </Screen>
  );
}

function Tile({ value, label, dark }: { value: number | string; label: string; dark?: boolean }) {
  return (
    <View style={[styles.tile, { backgroundColor: dark ? Colors.ink : Colors.mist }]}>
      <Text style={[styles.tileValue, dark && { color: Colors.white }]}>{value}</Text>
      <Text style={[Type.detail, { color: dark ? Colors.white : Colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  remove: { marginTop: 24 },
  flex: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  badge: { ...Type.small, backgroundColor: Colors.gold, color: Colors.ink, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 22, overflow: 'hidden' },
  who: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.butter, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: Fonts.section, fontSize: 20, color: Colors.ink },
  why: { marginTop: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.butter },
  tiles: { marginTop: 12, flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12 },
  tileValue: { fontFamily: Fonts.section, fontSize: 20, lineHeight: 26, color: Colors.ink },
  block: { marginTop: 14, marginHorizontal: 8, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { ...Type.small, backgroundColor: Colors.pill, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 18, overflow: 'hidden' },
  chipOn: { backgroundColor: Colors.ink, color: Colors.white },
  entry: { marginTop: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist, gap: 4 },
});
